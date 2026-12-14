-- Incremental placement workflow for the 17-table schema.
BEGIN;
SET LOCAL lock_timeout='3s';
CREATE TABLE il_private.placement_events(
 actor_id int NOT NULL, request_id uuid NOT NULL, command jsonb NOT NULL,
 placement_id int NOT NULL REFERENCES public.internship_placements,
 mandatory_ids int[], created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(actor_id,request_id)
);
ALTER TABLE il_private.placement_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON il_private.placement_events FROM PUBLIC,anon,authenticated;

-- Only the Coordinator sees the accepted application queue.
CREATE VIEW il_private.placement_candidates AS
 SELECT a.application_id AS id, s.student_no AS number,concat_ws(' ',s.first_name,s.last_name) AS student,
 s.program_code AS program,o.title,c.company_name AS company,o.required_hours AS hours,
 s.adviser_id AS adviser_id,o.supervisor_id AS supervisor_id,
 nullif(concat_ws(' ',fu.first_name,fu.last_name),'') AS adviser,
 nullif(concat_ws(' ',mu.first_name,mu.last_name),'') AS supervisor,
 p.placement_id AS placement,
 encode(sha256(convert_to(jsonb_build_array(a.application_id,a.updated_at,s.student_no,s.adviser_id,
 x.assigned_at,o.opportunity_id,o.updated_at,o.supervisor_id,o.required_hours,c.company_id,c.moa_start,c.moa_end)::text,'UTF8')),'hex') AS version,
 CASE
 WHEN p.placement_id IS NOT NULL THEN 'A placement already exists for this application.'
 WHEN EXISTS(SELECT FROM public.internship_placements ip JOIN public.applications aa USING(application_id)
   WHERE aa.student_no=a.student_no AND ip.placement_status='active') THEN 'This student already has an active placement.'
 WHEN NOT coalesce(u.account_status='active' AND NOT u.must_change_password AND u.auth_user_id IS NOT NULL,false)
 THEN 'The student account is not active.'
 WHEN NOT coalesce(fu.account_status='active' AND NOT fu.must_change_password AND fu.auth_user_id IS NOT NULL,false)
 THEN 'Assign an active Faculty Adviser to the section.'
 WHEN NOT coalesce(mu.account_status='active' AND NOT mu.must_change_password AND mu.auth_user_id IS NOT NULL,false)
 THEN 'Assign an active Intern Supervisor to the posting.'
 WHEN NOT coalesce(c.is_active AND public.internlink_today() BETWEEN c.moa_start AND c.moa_end,false)
 THEN 'The partnership is not current.'
 WHEN o.opp_status NOT IN ('active','filled') THEN 'The posting is unavailable.'
 WHEN (SELECT count(*) FROM public.applications aa WHERE aa.opportunity_id=o.opportunity_id AND aa.application_status='accepted')>o.slots
 THEN 'Accepted applications exceed posting capacity.'
 WHEN EXISTS(SELECT FROM public.requirements r WHERE r.is_mandatory AND r.phase='before' AND NOT EXISTS(
 SELECT FROM public.student_submissions d WHERE d.requirement_id=r.requirement_id AND d.student_no=s.student_no AND d.submission_status='accepted'))
 THEN 'Mandatory Before Internship documents need approval.'
 END AS blocker
 FROM public.applications a JOIN public.v_students s USING(student_no)
 JOIN public.users u ON u.user_id=s.user_id AND u.user_role='student'
 JOIN public.internship_opportunities o USING(opportunity_id)
 JOIN public.companies c USING(company_id)
 LEFT JOIN public.internship_placements p USING(application_id)
 LEFT JOIN public.section_assignments x ON (x.program_code,x.year_level,x.section,x.faculty_no)=(s.program_code,s.year_level,s.section,s.adviser_id)
 LEFT JOIN public.faculties f ON f.faculty_no=x.faculty_no AND NOT f.is_coordinator
 LEFT JOIN public.users fu ON fu.user_id=f.user_id AND fu.user_role='faculty'
 LEFT JOIN public.company_staff m ON m.staff_id=o.supervisor_id AND m.company_id=c.company_id AND m.user_role='supervisor'
 LEFT JOIN public.users mu ON mu.user_id=m.user_id AND mu.user_role='supervisor'
 WHERE a.application_status='accepted';
REVOKE ALL ON il_private.placement_candidates FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.il_placements(actor_id int)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog SET timezone='UTC' AS $$
 WITH actor AS (
 SELECT u.user_id,u.user_role,f.faculty_no,coalesce(f.is_coordinator,false) AS school,m.staff_id,m.company_id
 FROM public.users u LEFT JOIN public.faculties f ON u.user_id=f.user_id AND u.user_role='faculty'
 LEFT JOIN public.company_staff m ON u.user_id=m.user_id AND u.user_role=m.user_role
 WHERE u.user_id=$1 AND u.account_status='active' AND NOT u.must_change_password AND u.auth_user_id IS NOT NULL
 )
 SELECT jsonb_build_object('coordinator',actor.school,
 'candidates',CASE WHEN actor.school THEN coalesce((SELECT jsonb_agg(to_jsonb(q) ORDER BY q.id DESC)
  FROM il_private.placement_candidates q),'[]'::jsonb) ELSE '[]'::jsonb END,
 'placements',coalesce((SELECT jsonb_agg(jsonb_build_object(
  'id',p.placement_id,'application',a.application_id,'student',concat_ws(' ',su.first_name,su.last_name),
  'program',s.program_code,'title',o.title,'company',c.company_name,
  'adviser',concat_ws(' ',fu.first_name,fu.last_name),'supervisor',concat_ws(' ',mu.first_name,mu.last_name),
  'start',p.start_date,'end',p.end_date,'hours',p.required_hours,'status',p.placement_status,
  'rendered',h.hours_rendered,'approved',h.approved_hours,'remaining',h.remaining_hours,
  'version',p.updated_at,'reason',CASE WHEN actor.school THEN (SELECT e.command->>'reason' FROM il_private.placement_events e
    WHERE e.placement_id=p.placement_id AND e.command->>'type'='terminate' LIMIT 1) END,
  'facultyEvaluated',EXISTS(SELECT FROM public.evaluations ev WHERE ev.placement_id=p.placement_id AND ev.adviser_no=p.adviser_id),
  'companyEvaluated',EXISTS(SELECT FROM public.evaluations ev WHERE ev.placement_id=p.placement_id AND ev.supervisor_id=p.supervisor_id)
  ) ORDER BY p.placement_id DESC)
 FROM public.internship_placements p JOIN public.applications a USING(application_id)
 JOIN public.students s USING(student_no) JOIN public.users su ON su.user_id=s.user_id
 JOIN public.internship_opportunities o USING(opportunity_id) JOIN public.companies c USING(company_id)
 JOIN public.faculties f ON f.faculty_no=p.adviser_id JOIN public.users fu ON fu.user_id=f.user_id
 JOIN public.company_staff m ON m.staff_id=p.supervisor_id JOIN public.users mu ON mu.user_id=m.user_id
 JOIN public.v_placement_hours h ON h.placement_id=p.placement_id
 WHERE actor.school OR (actor.user_role='student' AND actor.user_id=s.user_id)
 OR (actor.user_role='faculty' AND actor.faculty_no=p.adviser_id)
 OR (actor.user_role='supervisor' AND actor.staff_id=p.supervisor_id)
 OR (actor.user_role='company' AND actor.company_id=o.company_id)),'[]'::jsonb))
 FROM actor
$$;

CREATE FUNCTION public.il_write_placement(actor_id int,request_id uuid,command jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET timezone='UTC' AS $$
DECLARE
 prior il_private.placement_events%rowtype;
 candidate il_private.placement_candidates%rowtype;
 target integer:=($3->>'id')::int;
 result int;
 required_ids int[];
BEGIN
 SET LOCAL lock_timeout='3s';
 PERFORM 1 FROM public.users u JOIN public.faculties f USING(user_id) WHERE u.user_id=$1
 AND u.account_status='active' AND u.user_role='faculty' AND f.is_coordinator
 AND u.auth_user_id IS NOT NULL AND NOT u.must_change_password FOR SHARE OF u,f;
 IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended($1::text||':'||$2::text,0));
 SELECT * INTO prior FROM il_private.placement_events e WHERE e.actor_id=$1 AND e.request_id=$2;
 IF FOUND THEN
  IF prior.command IS DISTINCT FROM $3 THEN RAISE unique_violation; END IF;
  RETURN prior.placement_id;
 END IF;
 IF $3->>'type'='create' THEN
  -- Serialize competing acceptances and placements for the same student.
  PERFORM 1 FROM public.applications a JOIN public.students s USING(student_no)
  JOIN public.users u ON u.user_id=s.user_id
  JOIN public.section_assignments x ON (x.program_code,x.year_level,x.section)=(s.program_code,s.year_level,s.section)
  JOIN public.faculties f ON f.faculty_no=x.faculty_no JOIN public.users fu ON fu.user_id=f.user_id
  JOIN public.internship_opportunities o USING(opportunity_id)
  JOIN public.companies c USING(company_id)
  JOIN public.company_staff m ON m.staff_id=o.supervisor_id JOIN public.users mu ON mu.user_id=m.user_id
  WHERE a.application_id=target AND a.application_status='accepted'
  FOR UPDATE OF s,o FOR SHARE OF a,u,x,f,fu,c,m,mu;
  IF NOT FOUND THEN RAISE serialization_failure; END IF;
  LOCK TABLE public.requirements IN SHARE MODE;
  SELECT * INTO candidate FROM il_private.placement_candidates q WHERE q.id=target;
  IF NOT FOUND OR candidate.blocker IS NOT NULL OR candidate.version IS DISTINCT FROM ($3->>'version')
   THEN RAISE serialization_failure; END IF;
  IF NOT coalesce(($3->>'hours')::integer BETWEEN 1 AND 10000 AND ($3->>'start')::date<=($3->>'end')::date,false)
   THEN RAISE check_violation; END IF;
  SELECT array_agg(requirement_id ORDER BY requirement_id) INTO required_ids FROM public.requirements WHERE is_mandatory;
  INSERT INTO public.internship_placements(application_id,adviser_id,supervisor_id,start_date,end_date,required_hours)
  VALUES(target,candidate.adviser_id,candidate.supervisor_id,($3->>'start')::date,($3->>'end')::date,($3->>'hours')::integer)
  RETURNING placement_id INTO result;
 ELSIF $3->>'type'='terminate' THEN
  IF NOT coalesce(($3->>'reason') ~ '[^[:space:]]' AND length($3->>'reason')<=2000,false) THEN RAISE check_violation; END IF;
  UPDATE public.internship_placements SET placement_status='terminated'
  WHERE placement_id=target AND placement_status='active' AND updated_at=($3->>'version')::timestamptz
  RETURNING placement_id INTO result;
  IF NOT FOUND THEN RAISE serialization_failure; END IF;
 ELSE RAISE check_violation;
 END IF;
 INSERT INTO il_private.placement_events(actor_id,request_id,command,placement_id,mandatory_ids)
 VALUES($1,$2,$3,result,required_ids);
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.il_placements(integer),public.il_write_placement(integer,uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.il_placements(integer),public.il_write_placement(integer,uuid,jsonb) TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
