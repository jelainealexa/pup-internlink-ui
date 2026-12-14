-- Apply after attendance.sql. Only daily reports carry placement hours.
BEGIN;
SET LOCAL lock_timeout='3s';
CREATE TABLE il_private.weekly_events(
 event_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 actor_id integer NOT NULL, request_id uuid NOT NULL, command jsonb NOT NULL,
 report_id integer NOT NULL REFERENCES public.progress_reports,
 snapshot jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(actor_id,request_id)
);
CREATE INDEX weekly_history ON il_private.weekly_events(report_id,event_id);
ALTER TABLE il_private.weekly_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON il_private.weekly_events FROM PUBLIC,anon,authenticated;

CREATE VIEW il_private.weekly_rows AS
 WITH periods AS (
 SELECT DISTINCT placement_id,report_date-(extract(isodow FROM report_date)::int-1) AS monday
 FROM public.progress_reports
 )
 SELECT p.placement_id AS placement,p.monday AS week,w.report_id AS id,w.activities AS tasks,
 w.report_status AS status,w.supervisor_remarks AS remarks,
 d.entries,d.hours,history.events,
 encode(sha256(convert_to(jsonb_build_array(to_jsonb(w),d.entries,history.latest)::text,'UTF8')),'hex') AS version
 FROM periods p
 LEFT JOIN public.progress_reports w ON w.placement_id=p.placement_id AND w.report_date=p.monday AND w.report_type='weekly'
 CROSS JOIN LATERAL (
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',r.id,'date',r.date,'hours',r.hours,
 'activity',r.activity,'status',r.status) ORDER BY r.date),'[]') AS entries,coalesce(sum(r.hours),0) AS hours
 FROM il_private.daily_records r WHERE r.placement=p.placement_id
 AND r.date BETWEEN p.monday AND p.monday+6 AND r.status<>'rejected'
 ) d
 CROSS JOIN LATERAL (
 SELECT max(event_id) AS latest,coalesce(jsonb_agg(jsonb_build_object(
 'type',command->>'type','text',command->>'text','decision',command->>'decision',
 'at',created_at,'snapshot',snapshot) ORDER BY event_id),'[]') AS events
 FROM il_private.weekly_events e WHERE e.report_id=w.report_id
 ) history WHERE w.report_id IS NOT NULL OR d.hours>0;
REVOKE ALL ON il_private.weekly_rows FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.il_weekly(actor_id integer)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog SET timezone='UTC' AS $$
 WITH scoped AS (SELECT public.il_placements($1)->'placements' AS items),
 visible AS (SELECT (item->>'id')::int AS pid,item FROM scoped,jsonb_array_elements(items) item)
 SELECT jsonb_build_object('today',public.internlink_today(),'weeks',coalesce((
 SELECT jsonb_agg(to_jsonb(r)||jsonb_build_object(
 'student',v.item->'student','company',v.item->'company','title',v.item->'title',
 'start',greatest(p.start_date,r.week),'end',least(p.end_date,r.week+6,public.internlink_today()),
 'active',p.placement_status='active' AND p.hours_approved_at IS NULL,
 'inDates',public.internlink_today() BETWEEN p.start_date AND p.end_date)
 ORDER BY r.week DESC,r.placement)
 FROM visible v JOIN il_private.weekly_rows r ON r.placement=v.pid
 JOIN public.internship_placements p ON p.placement_id=v.pid
 WHERE r.id IS NOT NULL OR u.user_role='student'),'[]'))
 FROM public.users u WHERE user_id=$1 AND user_role IN ('student','faculty','supervisor')
 AND account_status='active' AND NOT must_change_password AND auth_user_id IS NOT NULL
$$;

CREATE FUNCTION public.il_write_weekly(actor_id integer,request_id uuid,command jsonb)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET timezone='UTC' AS $$
DECLARE
 op text:=$3->>'type';
 pid int:=($3->>'placement')::int;
 monday date:=($3->>'week')::date;
 body text:=btrim($3->>'text');
 p public.internship_placements%rowtype;
 rec il_private.weekly_rows%rowtype;
 prior jsonb;
 rid int;
BEGIN
 SET LOCAL lock_timeout='3s';
 SELECT * INTO p FROM public.internship_placements WHERE placement_id=pid FOR UPDATE;
 IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
 IF op='remark' THEN
  PERFORM 1 FROM public.faculties f JOIN public.users u USING(user_id)
  WHERE f.faculty_no=p.adviser_id AND NOT f.is_coordinator AND u.user_role='faculty'
  AND u.user_id=$1 AND u.account_status='active' AND NOT u.must_change_password AND u.auth_user_id IS NOT NULL FOR SHARE OF f,u;
 ELSIF op='review' THEN
  PERFORM 1 FROM public.company_staff m JOIN public.users u USING(user_id)
  WHERE m.staff_id=p.supervisor_id AND m.user_id=$1 AND m.user_role='supervisor' AND u.user_role='supervisor'
   AND u.account_status='active' AND NOT u.must_change_password AND u.auth_user_id IS NOT NULL FOR SHARE OF m,u;
 ELSE
  PERFORM 1 FROM public.applications a JOIN public.students s USING(student_no) JOIN public.users u USING(user_id)
  WHERE a.application_id=p.application_id AND s.user_id=$1 AND u.user_role='student'
   AND u.account_status='active' AND NOT u.must_change_password AND u.auth_user_id IS NOT NULL FOR SHARE OF s,u;
 END IF;
 IF NOT FOUND THEN RAISE insufficient_privilege; END IF;

 SELECT e.command INTO prior FROM il_private.weekly_events e WHERE e.actor_id=$1 AND e.request_id=$2;
 IF FOUND THEN
  IF prior IS DISTINCT FROM $3 THEN RAISE unique_violation; END IF;
  RETURN true;
 END IF;
 IF p.placement_status<>'active' OR p.hours_approved_at IS NOT NULL THEN RAISE serialization_failure; END IF;
 IF NOT coalesce(extract(isodow FROM monday)=1 AND body ~ '[^[:space:]]' AND length(body)<=2000,false) THEN RAISE check_violation; END IF;
 SELECT * INTO rec FROM il_private.weekly_rows WHERE placement=pid AND week=monday;
 IF NOT FOUND OR rec.version IS DISTINCT FROM ($3->>'version') THEN RAISE serialization_failure; END IF;
 rid:=rec.id;
 IF op='submit' THEN
  IF public.internlink_today() NOT BETWEEN p.start_date AND p.end_date OR rec.hours<=0 THEN RAISE check_violation; END IF;
  IF rid IS NULL THEN
   INSERT INTO public.progress_reports(placement_id,report_type,report_date,activities)
   VALUES(pid,'weekly',monday,body) RETURNING report_id INTO rid;
  ELSIF rec.status='rejected' THEN
   UPDATE public.progress_reports SET report_status='pending',activities=body,supervisor_remarks=NULL WHERE report_id=rid;
  ELSE RAISE serialization_failure;
  END IF;
 ELSIF op='review' THEN
  IF rec.status IS DISTINCT FROM 'pending' THEN RAISE serialization_failure; END IF;
  IF NOT coalesce(($3->>'decision') IN ('approved','rejected'),false) OR
   (($3->>'decision')='approved' AND rec.hours<=0) THEN RAISE check_violation; END IF;
  UPDATE public.progress_reports SET report_status=($3->>'decision')::public.report_status,
   reviewed_by=p.supervisor_id,reviewed_at=now(),supervisor_remarks=body WHERE report_id=rid;
 ELSIF op IS DISTINCT FROM 'remark' OR rid IS NULL THEN RAISE check_violation;
 END IF;
 INSERT INTO il_private.weekly_events(actor_id,request_id,command,report_id,snapshot)
 VALUES($1,$2,$3,rid,CASE WHEN op='remark' THEN '[]'::jsonb ELSE rec.entries END);
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.il_weekly(integer),public.il_write_weekly(integer,uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.il_weekly(integer),public.il_write_weekly(integer,uuid,jsonb) TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
