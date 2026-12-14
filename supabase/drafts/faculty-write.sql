-- Local candidate. Apply only after checking identity defaults, grants and v_students.
BEGIN;
-- ON CONFLICT uses the deployed uq_section_one_adviser constraint.
CREATE SCHEMA IF NOT EXISTS il_private;
REVOKE ALL ON SCHEMA il_private FROM PUBLIC,anon,authenticated;
GRANT USAGE ON SCHEMA il_private TO service_role;
CREATE TABLE il_private.faculty_receipts(
 actor_id integer NOT NULL, request_id uuid NOT NULL, payload_hash text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(actor_id,request_id)
);
ALTER TABLE il_private.faculty_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON il_private.faculty_receipts FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON il_private.faculty_receipts TO service_role;

-- Fingerprint membership as well as the current assignment. Never return student IDs.
CREATE FUNCTION public.il_sections() RETURNS TABLE(
 program_code text, year_level int, section text, adviser text, students int, revision text
) LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT program_code::text,year_level,section::text,a.faculty_no::text,count(s.student_no)::int,
 encode(sha256(convert_to(jsonb_build_array(a.assignment_id,a.assigned_at,a.faculty_no,
 jsonb_agg(s.student_no ORDER BY s.student_no))::text,'UTF8')),'hex')
 FROM public.students s FULL JOIN public.section_assignments a USING(program_code,year_level,section)
 GROUP BY program_code,year_level,section,a.assignment_id,a.assigned_at,a.faculty_no
 ORDER BY 1,2,3
$$;

CREATE FUNCTION public.il_faculty_write(actor_id int, request_id uuid, payload jsonb)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE
 coordinator_no text;
 target_no text := payload->>'facultyNumber';
 owner_id int;
 prior public.users%ROWTYPE;
 old_department text;
 prior_hash text;
 fingerprint text := encode(sha256(convert_to(payload::text,'UTF8')),'hex');
 program text := payload->>'program';
 level_no int := (payload->>'year')::int;
 group_name text := payload->>'section';
BEGIN
 -- Low-volume administrative writes. Keep membership and placement checks stable.
 SET LOCAL lock_timeout = '3s';
 LOCK TABLE public.users, public.faculties, public.section_assignments IN SHARE ROW EXCLUSIVE MODE;
 SELECT f.faculty_no INTO coordinator_no FROM public.faculties f JOIN public.users u USING(user_id)
 WHERE u.user_id=$1 AND f.is_coordinator AND u.user_role='faculty' AND f.user_role='faculty'
 AND u.account_status='active' AND NOT u.must_change_password AND u.auth_user_id IS NOT NULL;
 IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
 SELECT r.payload_hash INTO prior_hash FROM il_private.faculty_receipts r
 WHERE r.actor_id=$1 AND r.request_id=$2;
 IF FOUND THEN
   IF prior_hash <> fingerprint THEN RAISE unique_violation; END IF;
   RETURN true;
 END IF;
 IF payload->>'type'='faculty.save' AND NOT (payload ? 'id') THEN
   IF payload->>'status' IS DISTINCT FROM 'pending' THEN RAISE check_violation; END IF;
   INSERT INTO public.users(first_name,last_name,email,user_role,account_status,must_change_password)
   VALUES(payload->>'firstName',payload->>'lastName',lower(payload->>'email'),'faculty','pending',true)
   RETURNING user_id INTO owner_id;
   INSERT INTO public.faculties(faculty_no,department_code,user_id,user_role,is_coordinator)
   VALUES(target_no,payload->>'departmentCode',owner_id,'faculty',false);
 ELSE
   SELECT f.user_id,f.department_code INTO owner_id,old_department FROM public.faculties f
   WHERE f.faculty_no=target_no AND NOT f.is_coordinator AND f.user_role='faculty';
   IF NOT FOUND THEN RAISE check_violation; END IF;
   SELECT * INTO prior FROM public.users WHERE user_id=owner_id AND user_role='faculty';
   IF NOT FOUND THEN RAISE check_violation; END IF;
   IF payload->>'type'='faculty.save' THEN
     IF payload->>'id' IS DISTINCT FROM target_no OR
        (payload->>'updatedAt')::timestamptz IS DISTINCT FROM prior.updated_at OR
        payload->>'oldDepartment' IS DISTINCT FROM old_department THEN RAISE serialization_failure; END IF;
     IF payload->>'status' IS DISTINCT FROM prior.account_status::text OR
        (lower(prior.email) IS DISTINCT FROM lower(payload->>'email') AND
        (prior.auth_user_id IS NOT NULL OR prior.account_status <> 'pending')) THEN
       RAISE check_violation;
     END IF;
     UPDATE public.users SET first_name=payload->>'firstName',last_name=payload->>'lastName',
       email=CASE WHEN prior.auth_user_id IS NULL AND prior.account_status='pending'
         THEN lower(payload->>'email') ELSE prior.email END, updated_at=clock_timestamp()
       WHERE user_id=owner_id;
     UPDATE public.faculties SET department_code=payload->>'departmentCode' WHERE user_id=owner_id;
   ELSIF payload->>'type'='faculty.assign-section' THEN
     IF prior.account_status <> 'active' OR prior.auth_user_id IS NULL OR prior.must_change_password
       THEN RAISE check_violation; END IF;
     LOCK TABLE public.students,public.applications,public.internship_placements IN SHARE MODE;
     IF payload->>'revision'='new' THEN
       IF NOT EXISTS(SELECT 1 FROM public.programs WHERE program_code=program) THEN RAISE check_violation; END IF;
       IF EXISTS(SELECT 1 FROM public.il_sections() s WHERE s.program_code=program AND s.year_level=level_no AND s.section=group_name) THEN RAISE serialization_failure; END IF;
     ELSIF NOT EXISTS(SELECT 1 FROM public.il_sections() s WHERE s.program_code=program
      AND s.year_level=level_no AND s.section=group_name AND s.revision=payload->>'revision')
      THEN RAISE serialization_failure; END IF;
     IF EXISTS(SELECT 1 FROM public.students s JOIN public.applications a USING(student_no)
       JOIN public.internship_placements p USING(application_id)
       WHERE s.program_code=program AND s.year_level=level_no AND s.section=group_name
       AND p.placement_status='active' AND p.adviser_id IS DISTINCT FROM target_no)
       THEN RAISE EXCEPTION USING ERRCODE='IL001', MESSAGE='Conflicting placement'; END IF;
     INSERT INTO public.section_assignments(program_code,year_level,section,faculty_no,assigned_by)
     VALUES(program,level_no,group_name,target_no,coordinator_no)
     ON CONFLICT(program_code,year_level,section) DO UPDATE SET
       faculty_no=excluded.faculty_no, assigned_by=excluded.assigned_by, assigned_at=clock_timestamp();
     IF EXISTS(SELECT 1 FROM public.students s LEFT JOIN public.v_students v USING(student_no)
       WHERE s.program_code=program AND s.year_level=level_no AND s.section=group_name
       AND v.adviser_id IS DISTINCT FROM target_no) THEN RAISE check_violation; END IF;
   ELSE RAISE check_violation;
   END IF;
 END IF;
 INSERT INTO il_private.faculty_receipts VALUES($1,$2,fingerprint,now());
 RETURN true;
END
$$;
REVOKE ALL ON FUNCTION public.il_sections(),public.il_faculty_write(int,uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.il_sections(),public.il_faculty_write(int,uuid,jsonb) TO service_role;
COMMIT;
