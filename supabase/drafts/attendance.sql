-- Incremental after placements.sql. Daily reports are the only hours ledger.
BEGIN;
SET LOCAL lock_timeout='3s';
CREATE TABLE il_private.daily_times(
 report_id integer PRIMARY KEY REFERENCES public.progress_reports,
 time_in time NOT NULL,time_out time NOT NULL,break_minutes integer NOT NULL,
 CHECK(time_out>time_in AND break_minutes>=0 AND
  extract(epoch FROM (time_out-time_in))/60-break_minutes BETWEEN 1 AND 720)
);
CREATE TABLE il_private.open_attendance(
 placement_id integer PRIMARY KEY REFERENCES public.internship_placements,
 work_date date NOT NULL,time_in time NOT NULL,revision uuid UNIQUE NOT NULL DEFAULT gen_random_uuid()
);
CREATE TABLE il_private.attendance_events(
 actor_id integer NOT NULL,request_id uuid NOT NULL,command jsonb NOT NULL,
 placement_id integer NOT NULL REFERENCES public.internship_placements,
 report_id integer REFERENCES public.progress_reports,previous_attempt jsonb,
 created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(actor_id,request_id)
);
ALTER TABLE il_private.daily_times ENABLE ROW LEVEL SECURITY;
ALTER TABLE il_private.open_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE il_private.attendance_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON il_private.daily_times,il_private.open_attendance,il_private.attendance_events FROM PUBLIC,anon,authenticated;

CREATE VIEW il_private.daily_records AS
 SELECT r.report_id AS id,r.placement_id AS placement,r.report_date AS date,
 to_char(t.time_in,'HH24:MI') AS start,to_char(t.time_out,'HH24:MI') AS finish,
 t.break_minutes AS pause,r.hours_rendered AS hours,r.activities AS activity,
 r.report_status AS status,r.supervisor_remarks AS remarks,r.reviewed_at AS reviewed,
 encode(sha256(convert_to(jsonb_build_array(r.report_id,r.submitted_at,r.report_status,
 r.reviewed_at,r.activities,r.hours_rendered,t.time_in,t.time_out,t.break_minutes)::text,'UTF8')),'hex') AS version
 FROM public.progress_reports r LEFT JOIN il_private.daily_times t USING(report_id)
 WHERE r.report_type='daily';
REVOKE ALL ON il_private.daily_records FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.il_attendance(actor_id integer)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog SET timezone='UTC' AS $$
 WITH visible AS (
  SELECT item,(item->>'id')::int AS pid
  FROM jsonb_array_elements(public.il_placements($1)->'placements') item
 )
 SELECT jsonb_build_object('today',public.internlink_today(),
 'placements',coalesce((SELECT jsonb_agg(jsonb_build_object(
  'id',pid,'student',item->'student','title',item->'title','company',item->'company',
  'status',item->'status','start',item->'start','end',item->'end',
  'hours',item->'hours','approved',item->'approved','rendered',item->'rendered','remaining',item->'remaining',
  'locked',p.hours_approved_at IS NOT NULL,
  'clock',CASE WHEN a.revision IS NOT NULL THEN jsonb_build_object('date',a.work_date,
   'start',to_char(a.time_in,'HH24:MI'),'revision',a.revision) END
 ) ORDER BY (p.placement_status='active') DESC,pid DESC) FROM visible
 JOIN public.internship_placements p ON p.placement_id=pid
 LEFT JOIN il_private.open_attendance a ON a.placement_id=pid),'[]'::jsonb),
 'records',coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.date DESC,r.id DESC)
 FROM il_private.daily_records r JOIN visible ON visible.pid=r.placement),'[]'::jsonb))
 FROM public.users WHERE user_id=$1 AND user_role IN ('student','faculty','supervisor')
 AND account_status='active' AND NOT must_change_password AND auth_user_id IS NOT NULL
$$;

CREATE FUNCTION public.il_write_attendance(actor_id integer,request_id uuid,command jsonb)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET timezone='UTC' AS $$
DECLARE
 op text:=$3->>'type';
 pid integer:=($3->>'placement')::int;
 p public.internship_placements%rowtype;
 earlier il_private.attendance_events%rowtype;
 opened il_private.open_attendance%rowtype;
 rec il_private.daily_records%rowtype;
 old_attempt jsonb;
 rid integer;
 today date:=public.internlink_today();
 local_time time:=date_trunc('minute',statement_timestamp() AT TIME ZONE 'Asia/Manila')::time;
 workday date;
 started time;
 finished time;
 pause integer;
 minutes integer;
 activity_text text:=btrim($3->>'activity');
 note text:=btrim($3->>'remarks');
BEGIN
 SET LOCAL lock_timeout='3s';
 SELECT * INTO p FROM public.internship_placements WHERE placement_id=pid FOR UPDATE;
 IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
 IF op='review' THEN
  PERFORM 1 FROM public.company_staff m JOIN public.users u USING(user_id)
  WHERE m.staff_id=p.supervisor_id AND m.user_id=$1 AND m.user_role='supervisor' AND u.user_role='supervisor'
   AND u.account_status='active' AND NOT u.must_change_password AND u.auth_user_id IS NOT NULL FOR SHARE OF m,u;
 ELSE
  PERFORM 1 FROM public.applications a JOIN public.students s USING(student_no) JOIN public.users u USING(user_id)
  WHERE a.application_id=p.application_id AND s.user_id=$1 AND u.user_role='student'
   AND u.account_status='active' AND NOT u.must_change_password AND u.auth_user_id IS NOT NULL FOR SHARE OF s,u;
 END IF;
 IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
 SELECT * INTO earlier FROM il_private.attendance_events e WHERE e.actor_id=$1 AND e.request_id=$2;
 IF FOUND THEN
  IF earlier.command IS DISTINCT FROM $3 THEN RAISE unique_violation; END IF;
  RETURN true;
 END IF;
 IF p.placement_status<>'active' OR p.hours_approved_at IS NOT NULL THEN RAISE serialization_failure; END IF;
 IF op='review' THEN
  IF NOT coalesce(($3->>'decision') IN ('approved','rejected') AND note ~ '[^[:space:]]' AND length(note)<=2000,false)
  THEN RAISE check_violation; END IF;
  rid:=($3->>'id')::int;
  PERFORM 1 FROM public.progress_reports WHERE report_id=rid AND placement_id=pid AND report_type='daily' FOR UPDATE;
  IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
  SELECT * INTO rec FROM il_private.daily_records WHERE id=rid;
  IF rec.status<>'pending' OR rec.version IS DISTINCT FROM ($3->>'version') THEN RAISE serialization_failure; END IF;
  UPDATE public.progress_reports SET report_status=($3->>'decision')::public.report_status,
   reviewed_by=p.supervisor_id,reviewed_at=now(),supervisor_remarks=note WHERE report_id=rid;
 ELSE
  IF today NOT BETWEEN p.start_date AND p.end_date THEN RAISE EXCEPTION 'outside placement' USING ERRCODE='IL003'; END IF;
  SELECT * INTO opened FROM il_private.open_attendance WHERE placement_id=pid;
  IF op='in' THEN
   IF opened.revision IS NOT NULL OR EXISTS(SELECT FROM public.progress_reports WHERE placement_id=pid AND report_type='daily' AND report_date=today)
   THEN RAISE unique_violation; END IF;
   INSERT INTO il_private.open_attendance(placement_id,work_date,time_in) VALUES(pid,today,local_time);
  ELSIF op='cancel' THEN
   IF opened.revision IS NULL OR opened.revision IS DISTINCT FROM ($3->>'revision')::uuid THEN RAISE serialization_failure; END IF;
   old_attempt:=to_jsonb(opened);
   DELETE FROM il_private.open_attendance WHERE placement_id=pid;
  ELSIF op IN ('log','out','correct') THEN
   IF op='out' THEN
    IF opened.revision IS NULL OR opened.revision IS DISTINCT FROM ($3->>'revision')::uuid THEN RAISE serialization_failure; END IF;
    workday:=opened.work_date;started:=opened.time_in;
    finished:=CASE WHEN $3 ? 'finish' THEN ($3->>'finish')::time WHEN workday=today THEN local_time END;
   ELSE
    workday:=($3->>'date')::date;
    started:=($3->>'start')::time;finished:=($3->>'finish')::time;
    IF opened.work_date=workday THEN RAISE unique_violation; END IF;
   END IF;
   pause:=($3->>'pause')::integer;
   minutes:=extract(epoch FROM (finished-started))::integer/60-pause;
   IF NOT coalesce(workday BETWEEN p.start_date AND least(today,p.end_date) AND started<finished
    AND (workday<today OR finished<=local_time) AND pause>=0 AND minutes BETWEEN 1 AND 720
    AND activity_text ~ '[^[:space:]]' AND length(activity_text)<=2000,false) THEN RAISE check_violation; END IF;
   IF op='correct' THEN
    rid:=($3->>'id')::integer;
    PERFORM 1 FROM public.progress_reports WHERE report_id=rid AND placement_id=pid AND report_date=workday AND report_type='daily' FOR UPDATE;
    IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
    SELECT * INTO rec FROM il_private.daily_records WHERE id=rid;
    IF rec.status<>'rejected' OR rec.version IS DISTINCT FROM ($3->>'version') THEN RAISE serialization_failure; END IF;
    SELECT to_jsonb(r)||jsonb_build_object('times',to_jsonb(t)) INTO old_attempt FROM public.progress_reports r LEFT JOIN il_private.daily_times t USING(report_id) WHERE report_id=rid;
    UPDATE public.progress_reports SET activities=activity_text,hours_rendered=round(minutes/60.0,2),
     report_status='pending',supervisor_remarks=NULL WHERE report_id=rid;
   ELSE
    INSERT INTO public.progress_reports(placement_id,report_type,report_date,hours_rendered,activities)
    VALUES(pid,'daily',workday,round(minutes/60.0,2),activity_text) RETURNING report_id INTO rid;
   END IF;
   INSERT INTO il_private.daily_times(report_id,time_in,time_out,break_minutes) VALUES(rid,started,finished,pause)
   ON CONFLICT(report_id) DO UPDATE SET time_in=excluded.time_in,time_out=excluded.time_out,break_minutes=excluded.break_minutes;
   IF op='out' THEN DELETE FROM il_private.open_attendance WHERE placement_id=pid; END IF;
  ELSE RAISE check_violation;
  END IF;
 END IF;
 INSERT INTO il_private.attendance_events(actor_id,request_id,command,placement_id,report_id,previous_attempt)
 VALUES($1,$2,$3,pid,rid,old_attempt);
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.il_attendance(integer),public.il_write_attendance(integer,uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.il_attendance(integer),public.il_write_attendance(integer,uuid,jsonb) TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
