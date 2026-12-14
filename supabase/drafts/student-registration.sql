-- Staging candidate only. Requires a reviewed student-number migration and the unique section key.
BEGIN;
SET LOCAL lock_timeout='3s';
CREATE UNIQUE INDEX il_student_number_ci ON public.students(lower(btrim(student_no)));
CREATE SCHEMA IF NOT EXISTS il_private;
REVOKE ALL ON SCHEMA il_private FROM PUBLIC,anon,authenticated;
CREATE TABLE il_private.registrations(
 actor_id int NOT NULL, request_id uuid NOT NULL, fingerprint bytea NOT NULL,
 user_id int UNIQUE NOT NULL REFERENCES public.users(user_id),
 number text NOT NULL, email text NOT NULL, proof text UNIQUE CHECK(length(proof)=64),
 ticket uuid UNIQUE DEFAULT gen_random_uuid(), expires_at timestamptz NOT NULL DEFAULT now()+interval '24 hours',
 PRIMARY KEY(actor_id,request_id)
);
REVOKE ALL ON il_private.registrations FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.il_register_student(actor_id int,request_id uuid,entry jsonb,proof text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
 adviser text;
 existing text;
 program text:=entry->>'program';
 lvl int:=(entry->>'yearLevel')::int;
 grp text:=entry->>'section';
 num text:=entry->>'studentNumber';
 mail text:=lower(entry->>'email');
 uid int;
 signature bytea:=sha256(convert_to(entry::text,'UTF8'));
 receipt il_private.registrations%ROWTYPE;
BEGIN
 SET LOCAL lock_timeout='3s';
 LOCK TABLE public.users,public.faculties,public.section_assignments,public.students IN SHARE ROW EXCLUSIVE MODE;
 SELECT f.faculty_no INTO adviser FROM public.faculties f JOIN public.users u USING(user_id)
 WHERE u.user_id=$1 AND u.user_role='faculty' AND f.user_role='faculty' AND NOT f.is_coordinator
 AND u.account_status='active' AND NOT u.must_change_password AND u.auth_user_id IS NOT NULL;
 IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
 SELECT * INTO receipt FROM il_private.registrations r WHERE r.actor_id=$1 AND r.request_id=$2;
 IF FOUND THEN
   IF receipt.fingerprint<>signature OR receipt.proof IS NULL OR receipt.proof IS DISTINCT FROM $4
      OR receipt.expires_at<=now() OR NOT EXISTS(SELECT 1 FROM public.v_students v
      WHERE v.student_no=receipt.number AND v.adviser_id=adviser AND v.account_status='pending'
      AND lower(v.email)=receipt.email) THEN RAISE unique_violation; END IF;
   RETURN true;
 END IF;
 IF nullif(btrim(num),'') IS NULL OR length(num)>15 OR num<>btrim(num)
 OR mail IS NULL OR mail !~ '^[^[:space:]@]+@[^[:space:]@]+$'
 OR nullif(btrim(entry->>'firstName'),'') IS NULL OR nullif(btrim(entry->>'lastName'),'') IS NULL
 OR nullif(btrim(grp),'') IS NULL OR lvl IS NULL OR lvl NOT BETWEEN 1 AND 4 OR (entry->>'contactNo' IS NOT NULL AND entry->>'contactNo' !~ '^[0-9]{11}$')
 OR $4 IS NULL OR $4 !~ '^[a-f0-9]{64}$'
 OR NOT EXISTS(SELECT 1 FROM public.programs WHERE program_code=program)
 THEN RAISE check_violation; END IF;
 IF EXISTS(SELECT 1 FROM public.users WHERE lower(btrim(email))=mail)
 OR EXISTS(SELECT 1 FROM auth.users WHERE lower(email)=mail) THEN RAISE unique_violation; END IF;
 SELECT faculty_no INTO existing FROM public.section_assignments
 WHERE program_code=program AND year_level=lvl AND section=grp;
 IF NOT FOUND OR existing IS DISTINCT FROM adviser THEN RAISE insufficient_privilege; END IF;
 -- The deployed function returns users.user_id, not students.student_no.
 uid := public.register_student(
   p_first_name=>entry->>'firstName',p_last_name=>entry->>'lastName',p_email=>mail,
   p_student_no=>num,p_program_code=>program,p_year_level=>lvl,p_section=>grp,
   p_registered_by=>adviser,p_contact_no=>entry->>'contactNo');
 IF uid IS NULL OR NOT EXISTS (
 SELECT 1 FROM public.users u JOIN public.students s USING(user_id)
 WHERE u.user_id=uid AND s.student_no=num AND s.program_code=program AND s.year_level=lvl AND s.section=grp
 AND s.pre_registered_by=adviser AND u.user_role='student' AND u.account_status='pending'
 AND u.must_change_password AND u.auth_user_id IS NULL AND lower(u.email)=mail) THEN RAISE check_violation; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.v_students v WHERE v.student_no=num AND v.adviser_id=adviser)
 THEN RAISE check_violation; END IF;
 INSERT INTO il_private.registrations(actor_id,request_id,fingerprint,user_id,number,email,proof)
 VALUES($1,$2,signature,uid,num,mail,$4);
 RETURN true;
END $$;

CREATE FUNCTION public.il_student_ticket(num text,mail text,proof text)
RETURNS uuid LANGUAGE sql SECURITY DEFINER STABLE SET search_path=pg_catalog AS $$
 SELECT r.ticket FROM il_private.registrations r JOIN public.users u USING(user_id)
 JOIN public.students s USING(user_id)
 WHERE r.number=$1 AND s.student_no=$1 AND r.email=lower($2) AND lower(u.email)=r.email
 AND r.proof=$3 AND r.expires_at>now() AND u.user_role='student' AND s.user_role='student'
 AND u.account_status='pending' AND u.must_change_password AND u.auth_user_id IS NULL
$$;
REVOKE ALL ON FUNCTION public.il_register_student(int,uuid,jsonb,text),public.il_student_ticket(text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.il_register_student(int,uuid,jsonb,text),public.il_student_ticket(text,text,text) TO service_role;

-- Only admin-supplied app metadata can opt into this transaction.
CREATE FUNCTION il_private.activate_student() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE uid int;
BEGIN
 UPDATE il_private.registrations r SET proof=NULL,ticket=NULL
 WHERE r.ticket=(NEW.raw_app_meta_data->>'il_ticket')::uuid AND r.email=lower(NEW.email)
 AND r.proof IS NOT NULL AND r.expires_at>now()
 AND EXISTS(SELECT 1 FROM public.students s WHERE s.user_id=r.user_id
 AND s.student_no=r.number AND s.user_role='student') RETURNING r.user_id INTO uid;
 IF NOT FOUND THEN RAISE check_violation; END IF;
 UPDATE public.users SET auth_user_id=NEW.id,account_status='active',must_change_password=false,
 first_name=coalesce(nullif(btrim(NEW.raw_user_meta_data->>'first_name'),''),first_name),
 last_name=coalesce(nullif(btrim(NEW.raw_user_meta_data->>'last_name'),''),last_name),
 updated_at=now()
 WHERE user_id=uid AND user_role='student' AND account_status='pending'
 AND must_change_password AND auth_user_id IS NULL AND lower(email)=lower(NEW.email);
 IF NOT FOUND THEN RAISE check_violation; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION il_private.activate_student() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER il_student_activation AFTER INSERT ON auth.users
 FOR EACH ROW WHEN (NEW.raw_app_meta_data ? 'il_ticket') EXECUTE FUNCTION il_private.activate_student();
COMMIT;
