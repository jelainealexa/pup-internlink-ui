-- Apply after weekly.sql. Certificate records track existing issuances only.
BEGIN;
SET LOCAL lock_timeout='3s';
CREATE TABLE il_private.completion_events(
 actor_id integer NOT NULL REFERENCES public.users, request_id uuid NOT NULL,
 placement_id integer NOT NULL REFERENCES public.internship_placements,
 command jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(actor_id,request_id)
);
CREATE TABLE il_private.certificates(
 placement_id integer PRIMARY KEY REFERENCES public.internship_placements,
 number text NOT NULL CHECK (length(number) BETWEEN 1 AND 100 AND number ~ '[^[:space:]]'),
 issue_date date NOT NULL, recorded_by integer NOT NULL REFERENCES public.users,
 recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX certificate_number ON il_private.certificates(lower(number));
ALTER TABLE il_private.completion_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE il_private.certificates ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON il_private.completion_events,il_private.certificates FROM PUBLIC,anon,authenticated;

CREATE VIEW il_private.completion_state AS
 SELECT p.placement_id AS id, p.placement_status AS status,p.start_date AS start,
 p.required_hours AS required,h.approved_hours AS approved,
 (p.hours_approved_at IS NOT NULL AND p.hours_approved_by=p.supervisor_id) AS locked,
 (p.confirmed_at AT TIME ZONE 'Asia/Manila')::date AS completed,
 EXISTS(SELECT FROM il_private.open_attendance t WHERE t.placement_id=p.placement_id) AS open,
 (SELECT count(*) FROM public.progress_reports r WHERE r.placement_id=p.placement_id AND r.report_status='pending') AS pending,
 frozen.placement_id IS NOT NULL AS captured,
 (SELECT count(*) FROM unnest(frozen.mandatory_ids) AS required(id)
 WHERE NOT EXISTS(SELECT FROM public.student_submissions s WHERE s.student_no=a.student_no
 AND s.requirement_id=required.id AND s.submission_status='accepted')) AS missing,
 ev1.evaluation_id IS NOT NULL AS company_done,ev2.evaluation_id IS NOT NULL AS adviser_done,
 CASE WHEN c.number IS NOT NULL THEN jsonb_build_object('number',c.number,'date',c.issue_date) END AS certificate,
 encode(sha256(convert_to(jsonb_build_array(p.updated_at,frozen.mandatory_ids,p.adviser_id,p.supervisor_id,p.application_id,p.required_hours,
 p.placement_status,p.hours_approved_at,p.confirmed_at,h.approved_hours,ev1.evaluation_id,ev2.evaluation_id,c.number,
 (SELECT revision FROM il_private.open_attendance WHERE placement_id=p.placement_id),
 (SELECT jsonb_agg(jsonb_build_array(report_id,report_status,submitted_at,hours_rendered) ORDER BY report_id)
 FROM public.progress_reports WHERE placement_id=p.placement_id),
 (SELECT jsonb_agg(s.requirement_id ORDER BY s.requirement_id) FROM public.student_submissions s
 WHERE s.student_no=a.student_no AND s.requirement_id=ANY(frozen.mandatory_ids) AND s.submission_status='accepted')
 )::text,'UTF8')),'hex') AS version
 FROM public.internship_placements p JOIN public.applications a USING(application_id)
 JOIN public.v_placement_hours h USING(placement_id)
 LEFT JOIN il_private.placement_events frozen ON frozen.placement_id=p.placement_id AND frozen.command->>'type'='create'
 LEFT JOIN public.evaluations ev1 ON ev1.placement_id=p.placement_id AND ev1.supervisor_id=p.supervisor_id
 LEFT JOIN public.evaluations ev2 ON ev2.placement_id=p.placement_id AND ev2.adviser_no=p.adviser_id
 LEFT JOIN il_private.certificates c ON c.placement_id=p.placement_id;
REVOKE ALL ON il_private.completion_state FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.il_completion(actor_id integer)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog SET timezone='UTC' AS $$
 WITH visible AS (SELECT item FROM jsonb_array_elements(public.il_placements($1)->'placements') item)
 SELECT jsonb_build_object('today',public.internlink_today(),'placements',coalesce((
 SELECT jsonb_agg(to_jsonb(s)||jsonb_build_object('student',item->'student','company',item->'company',
 'title',item->'title','adviser',item->'adviser','supervisor',item->'supervisor',
 'results',coalesce((SELECT jsonb_agg(jsonb_build_object('kind',e.evaluation_type,'score',e.score,
 'comments',e.comments,'date',e.date_evaluated) ORDER BY e.evaluation_type)
 FROM public.evaluations e WHERE e.placement_id=s.id AND
 ((u.user_role='student' AND s.status='completed') OR (u.user_role='faculty' AND f.is_coordinator)
 OR (u.user_role='faculty' AND e.adviser_no=f.faculty_no)
 OR (u.user_role='supervisor' AND e.supervisor_id=m.staff_id))),'[]'::jsonb))
 ORDER BY (s.status='active') DESC,s.id DESC)
 FROM visible JOIN il_private.completion_state s ON s.id=(item->>'id')::int),'[]'::jsonb))
 FROM public.users u LEFT JOIN public.faculties f ON f.user_id=u.user_id AND u.user_role='faculty'
 LEFT JOIN public.company_staff m ON m.user_id=u.user_id AND m.user_role='supervisor' AND u.user_role='supervisor'
 WHERE u.user_id=$1 AND u.user_role IN ('faculty','student','supervisor') AND u.account_status='active'
 AND NOT u.must_change_password AND u.auth_user_id IS NOT NULL
$$;

CREATE FUNCTION public.il_write_completion(actor_id integer,request_id uuid,command jsonb)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET timezone='UTC' AS $$
DECLARE
 pid integer:=($3->>'placement')::int;
 op text:=$3->>'type';
 p public.internship_placements%rowtype;
 s il_private.completion_state%rowtype;
 prior jsonb;
 supervisor boolean;
 today date:=public.internlink_today();
 body text:=btrim($3->>'comments');
 cert text:=btrim($3->>'number');
BEGIN
 SET LOCAL lock_timeout='3s';
 SELECT * INTO p FROM public.internship_placements WHERE placement_id=pid FOR UPDATE;
 IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
 PERFORM 1 FROM public.users u JOIN public.company_staff m USING(user_id)
 WHERE u.user_id=$1 AND u.account_status='active' AND NOT u.must_change_password AND u.auth_user_id IS NOT NULL
 AND u.user_role='supervisor' AND m.user_role='supervisor' AND m.staff_id=p.supervisor_id FOR SHARE OF u,m;
 supervisor:=FOUND;
 IF supervisor THEN
  IF op NOT IN ('evaluate','approve') THEN RAISE insufficient_privilege; END IF;
 ELSE
  PERFORM 1 FROM public.users u JOIN public.faculties f USING(user_id)
  WHERE u.user_id=$1 AND u.account_status='active' AND NOT u.must_change_password AND u.auth_user_id IS NOT NULL
  AND u.user_role='faculty' AND ((f.is_coordinator AND op='certificate') OR
  (NOT f.is_coordinator AND f.faculty_no=p.adviser_id AND op IN ('evaluate','complete'))) FOR SHARE OF u,f;
  IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
 END IF;
 SELECT e.command INTO prior FROM il_private.completion_events e WHERE e.actor_id=$1 AND e.request_id=$2;
 IF FOUND THEN
  IF prior IS DISTINCT FROM $3 THEN RAISE unique_violation; END IF;
  RETURN true;
 END IF;
 IF op='complete' THEN
  PERFORM 1 FROM public.student_submissions t JOIN public.applications a USING(student_no)
  WHERE a.application_id=p.application_id AND t.submission_status='accepted' FOR SHARE OF t;
 END IF;
 SELECT * INTO STRICT s FROM il_private.completion_state WHERE id=pid;
 IF s.version IS DISTINCT FROM ($3->>'version') THEN RAISE serialization_failure; END IF;
 IF op='certificate' THEN
  IF NOT coalesce(s.status='completed' AND s.certificate IS NULL AND cert ~ '[^[:space:]]'
    AND length(cert)<=100 AND ($3->>'date')::date BETWEEN s.completed AND today,false) THEN RAISE check_violation; END IF;
  INSERT INTO il_private.certificates(placement_id,number,issue_date,recorded_by)
  VALUES(pid,cert,($3->>'date')::date,$1);
 ELSIF s.status<>'active' THEN RAISE serialization_failure;
 ELSIF op='evaluate' THEN
  IF NOT coalesce(($3->>'date')::date BETWEEN p.start_date AND today AND body ~ '[^[:space:]]'
   AND length(body)<=2000 AND ($3->>'score') ~ '^[1-9][0-9]?$|^100$',false) THEN RAISE check_violation; END IF;
  INSERT INTO public.evaluations(placement_id,evaluation_type,score,comments,date_evaluated,supervisor_id,adviser_no)
  VALUES(pid,(CASE WHEN supervisor THEN 'company' ELSE 'adviser' END)::public.evaluation_type,
   ($3->>'score')::int,body,($3->>'date')::date,CASE WHEN supervisor THEN p.supervisor_id END,
   CASE WHEN NOT supervisor THEN p.adviser_id END);
 ELSIF s.approved<s.required OR s.pending>0 OR s.open THEN RAISE check_violation;
 ELSIF op='approve' AND p.hours_approved_at IS NULL THEN
  UPDATE public.internship_placements SET hours_approved_by=p.supervisor_id,hours_approved_at=now() WHERE placement_id=pid;
 ELSIF op='complete' AND s.locked AND s.company_done AND s.adviser_done AND s.captured AND s.missing=0 THEN
  UPDATE public.internship_placements SET placement_status='completed',confirmed_by=p.adviser_id,confirmed_at=now()
  WHERE placement_id=pid;
 ELSE RAISE check_violation;
 END IF;
 INSERT INTO il_private.completion_events(actor_id,request_id,placement_id,command) VALUES($1,$2,pid,$3);
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.il_completion(integer),public.il_write_completion(integer,uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.il_completion(integer),public.il_write_completion(integer,uuid,jsonb) TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
