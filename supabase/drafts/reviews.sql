-- Incremental migration after student-dashboard.sql. Server calls only.
BEGIN;
SET LOCAL lock_timeout='3s';
CREATE TABLE il_private.review_receipts(
 actor_id integer NOT NULL, request_id uuid NOT NULL, command jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(actor_id,request_id)
);
ALTER TABLE il_private.review_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON il_private.review_receipts FROM PUBLIC,anon,authenticated;

-- One scope definition shared by list, file access and decisions.
CREATE VIEW il_private.review_scope AS
 SELECT f.user_id AS actor, 'requirement'::text AS kind,d.submission_id AS id,
 concat_ws(' ',s.first_name,s.last_name) AS student,s.student_no AS number,
 s.program_code AS program,r.requirement_name AS title,r.phase::text AS context,
 d.date_submitted AS submitted,d.submission_status::text AS status,d.remarks,
 d.reviewed_at AS decided,d.file_path AS object_key,
 encode(sha256(convert_to(jsonb_build_array(d.updated_at,d.file_path,r.requirement_id,
  r.requirement_name,r.phase,s.student_no,s.adviser_id)::text,'UTF8')),'hex') AS version
 FROM public.student_submissions d JOIN public.v_students s USING(student_no)
 JOIN public.requirements r USING(requirement_id)
 JOIN public.faculties f ON f.faculty_no=s.adviser_id AND NOT f.is_coordinator AND f.user_role='faculty'
 JOIN public.users u ON u.user_id=f.user_id AND u.user_role='faculty'
 WHERE u.account_status='active' AND NOT u.must_change_password AND u.auth_user_id IS NOT NULL
 UNION ALL
 SELECT staff.user_id,'application',a.application_id,concat_ws(' ',s.first_name,s.last_name),
 NULL,s.program_code,o.title,c.company_name,a.date_applied,a.application_status::text,
 a.decision_remarks,a.decided_at,NULL,
 encode(sha256(convert_to(jsonb_build_array(a.updated_at,a.student_no,a.opportunity_id,
 o.updated_at,o.company_id,staff.staff_id)::text,'UTF8')),'hex')
 FROM public.applications a JOIN public.v_students s USING(student_no)
 JOIN public.internship_opportunities o USING(opportunity_id)
 JOIN public.companies c USING(company_id)
 JOIN public.company_staff staff ON staff.company_id=c.company_id AND staff.user_role='company'
 JOIN public.users u ON u.user_id=staff.user_id AND u.user_role='company'
 WHERE u.account_status='active' AND NOT u.must_change_password AND u.auth_user_id IS NOT NULL;
REVOKE ALL ON il_private.review_scope FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.il_reviews(actor_id integer,review_kind text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog SET timezone='UTC' AS $$
 SELECT coalesce(jsonb_agg(to_jsonb(q)-'actor'-'object_key'
   ORDER BY (q.status='pending') DESC,q.submitted DESC,q.id DESC),'[]'::jsonb)
 FROM il_private.review_scope q WHERE q.actor=$1 AND q.kind=$2
$$;

CREATE FUNCTION public.il_review_file(actor_id integer,submission integer,revision text)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog SET timezone='UTC' AS $$
 SELECT q.object_key FROM il_private.review_scope q
 JOIN public.students s ON s.student_no=q.number
 JOIN public.student_submissions d ON d.submission_id=q.id AND d.student_no=s.student_no
 WHERE q.actor=$1 AND q.kind='requirement' AND q.id=$2 AND q.version=$3
 AND q.object_key ~ ('^students/'||s.user_id||'/'||d.requirement_id||'/[0-9a-f-]{36}-[0-9a-f]{64}[.](txt|pdf|png|jpg)$')
$$;

CREATE FUNCTION public.il_decide_review(actor_id integer,request_id uuid,command jsonb)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET timezone='UTC' AS $$
DECLARE
 kind_name text:=$3->>'kind';
 target integer:=($3->>'id')::integer;
 verdict text:=$3->>'decision';
 note text:=nullif(btrim($3->>'reason'),'');
 current_item il_private.review_scope%rowtype;
 prior jsonb;
 reviewer text;
 staff integer;
 posting integer;
BEGIN
 SET LOCAL lock_timeout='3s';
 IF verdict IS NULL OR verdict NOT IN ('accepted','rejected') OR $2 IS NULL
 OR (verdict='rejected' AND (note IS NULL OR note !~ '[^[:space:]]')) OR length(note)>2000
 THEN RAISE check_violation; END IF;
 IF kind_name='requirement' THEN
  SELECT f.faculty_no INTO reviewer FROM public.student_submissions d
   JOIN public.students s ON s.student_no=d.student_no
   JOIN public.section_assignments x ON (x.program_code,x.year_level,x.section)=(s.program_code,s.year_level,s.section)
   JOIN public.faculties f ON f.faculty_no=x.faculty_no
   JOIN public.users u ON u.user_id=f.user_id
   JOIN public.requirements r ON r.requirement_id=d.requirement_id
   WHERE d.submission_id=target AND f.user_id=$1 AND NOT f.is_coordinator
   FOR UPDATE OF d FOR SHARE OF x,f,u,r,s;
  IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
 ELSIF kind_name='application' THEN
  SELECT st.staff_id,o.opportunity_id INTO staff,posting FROM public.applications a
   JOIN public.internship_opportunities o USING(opportunity_id)
   JOIN public.company_staff st ON st.company_id=o.company_id
   JOIN public.users u ON u.user_id=st.user_id
   WHERE a.application_id=target AND st.user_id=$1 AND st.user_role='company'
   FOR UPDATE OF o,a FOR SHARE OF st,u;
  IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
 ELSE RAISE insufficient_privilege;
 END IF;
 SELECT * INTO current_item FROM il_private.review_scope q WHERE q.actor=$1 AND q.kind=kind_name AND q.id=target;
 IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
 SELECT t.command INTO prior FROM il_private.review_receipts t WHERE t.actor_id=$1 AND t.request_id=$2;
 IF FOUND THEN
  IF prior IS DISTINCT FROM $3 THEN RAISE unique_violation; END IF;
  RETURN true;
 END IF;
 IF current_item.status<>'pending' OR current_item.version IS DISTINCT FROM ($3->>'version')
 THEN RAISE serialization_failure; END IF;
 IF kind_name='requirement' THEN
  UPDATE public.student_submissions SET submission_status=verdict::public.submission_status,
   reviewed_by=reviewer,reviewed_at=now(),remarks=note WHERE submission_id=target;
 ELSE
  IF verdict='accepted' THEN
   PERFORM 1 FROM public.internship_opportunities o JOIN public.companies c USING(company_id)
    JOIN public.applications a USING(opportunity_id)
    JOIN public.students s USING(student_no) JOIN public.users u ON u.user_id=s.user_id
    JOIN public.company_staff mentor ON mentor.staff_id=o.supervisor_id AND mentor.company_id=o.company_id AND mentor.user_role='supervisor'
    JOIN public.users mu ON mu.user_id=mentor.user_id AND mu.account_status='active' AND NOT mu.must_change_password AND mu.auth_user_id IS NOT NULL
    WHERE a.application_id=target AND o.opp_status='active' AND c.is_active
    AND public.internlink_today() BETWEEN c.moa_start AND c.moa_end
    AND u.account_status='active' AND NOT u.must_change_password AND u.auth_user_id IS NOT NULL
    FOR SHARE OF c,u,mentor,mu;
   IF NOT FOUND THEN RAISE check_violation; END IF;
   IF NOT EXISTS(SELECT FROM public.v_opportunity_slots WHERE opportunity_id=posting AND available_slots>0)
   THEN RAISE EXCEPTION 'capacity' USING ERRCODE='IL001'; END IF;
   IF EXISTS(SELECT FROM public.requirements r WHERE r.phase='before' AND r.is_mandatory
    AND NOT EXISTS(SELECT FROM public.student_submissions d JOIN public.applications a USING(student_no)
     WHERE a.application_id=target AND d.requirement_id=r.requirement_id AND d.submission_status='accepted'))
   THEN RAISE EXCEPTION 'requirements' USING ERRCODE='IL002'; END IF;
  END IF;
  UPDATE public.applications SET application_status=verdict::public.application_status,
   decided_by=staff,decided_at=now(),decision_remarks=note WHERE application_id=target;
 END IF;
 INSERT INTO il_private.review_receipts(actor_id,request_id,command) VALUES($1,$2,$3);
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.il_reviews(integer,text),public.il_review_file(integer,integer,text),
 public.il_decide_review(integer,uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.il_reviews(integer,text),public.il_review_file(integer,integer,text),
 public.il_decide_review(integer,uuid,jsonb) TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
