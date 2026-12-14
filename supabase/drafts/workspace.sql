-- Apply after analytics.sql. No authentication secrets are stored here.
BEGIN;
SET LOCAL lock_timeout='3s';
ALTER TABLE il_private.registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE il_private.partner_events ENABLE ROW LEVEL SECURITY;
CREATE TABLE il_private.account_preferences(
 user_id integer PRIMARY KEY REFERENCES public.users ON DELETE CASCADE,
 preferences jsonb NOT NULL, revision uuid NOT NULL DEFAULT gen_random_uuid()
);
CREATE TABLE il_private.account_receipts(
 actor_id integer NOT NULL REFERENCES public.users ON DELETE CASCADE,
 request_id uuid NOT NULL, digest bytea NOT NULL, PRIMARY KEY(actor_id,request_id)
);
ALTER TABLE il_private.account_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE il_private.account_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON il_private.account_preferences,il_private.account_receipts FROM PUBLIC,anon,authenticated;

CREATE VIEW il_private.account_scope AS
 SELECT u.user_id,u.first_name,u.last_name,u.email,u.user_role,f.is_coordinator AS school,m.company_id,m.staff_id,
 coalesce(p.preferences,'{"documents":true,"evaluations":true,"progress":true,"partnerships":true,"applications":true}'::jsonb) AS preferences,
 encode(sha256(convert_to(jsonb_build_array(u.user_id,u.auth_user_id,u.email,u.first_name,u.last_name,u.user_role,
 u.updated_at,p.revision,f.is_coordinator,m.staff_id)::text,'UTF8')),'hex') AS version
 FROM public.users u LEFT JOIN il_private.account_preferences p USING(user_id)
 LEFT JOIN public.faculties f ON f.user_id=u.user_id AND u.user_role='faculty'
 LEFT JOIN public.company_staff m ON m.user_id=u.user_id AND m.user_role=u.user_role
 WHERE u.account_status='active' AND u.auth_user_id IS NOT NULL AND NOT u.must_change_password;
REVOKE ALL ON il_private.account_scope FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.il_account(actor_id integer)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog SET timezone='UTC' AS $$
 WITH me AS (SELECT * FROM il_private.account_scope WHERE user_id=$1),
 mine AS (SELECT item,(item->>'id')::int AS id FROM jsonb_array_elements(public.il_placements($1)->'placements') item
 WHERE item->>'status'='active')
 SELECT jsonb_build_object('first',coalesce(first_name,''),'last',coalesce(last_name,''),'email',email,
 'version',version,'preferences',preferences,
 'alerts',jsonb_strip_nulls(jsonb_build_object(
 'documents',CASE WHEN user_role='student' THEN (SELECT count(*) FROM public.student_submissions d JOIN public.students s USING(student_no)
 WHERE s.user_id=$1 AND d.submission_status='rejected')
 WHEN user_role='faculty' AND NOT school THEN (SELECT count(*) FROM il_private.review_scope WHERE actor=$1 AND kind='requirement' AND status='pending')
 WHEN school THEN (SELECT count(*) FROM public.student_submissions WHERE submission_status='pending') END,
 'progress',CASE WHEN user_role='student' THEN (SELECT count(*) FROM mine JOIN public.progress_reports r ON r.placement_id=mine.id WHERE report_status='rejected')
 WHEN user_role IN ('supervisor','faculty') THEN (SELECT count(*) FROM mine JOIN public.progress_reports r ON r.placement_id=mine.id WHERE report_status='pending') END,
 'evaluations',CASE WHEN user_role IN ('student','supervisor','faculty') THEN (
 SELECT coalesce(sum((CASE WHEN user_role IN ('supervisor','student') OR school THEN (NOT (item->>'companyEvaluated')::boolean)::int ELSE 0 END)
 + CASE WHEN user_role IN ('student','faculty') THEN (NOT (item->>'facultyEvaluated')::boolean)::int ELSE 0 END),0) FROM mine) END,
 'applications',CASE WHEN user_role='company' THEN (SELECT count(*) FROM il_private.review_scope WHERE actor=$1 AND kind='application' AND status='pending')
 WHEN school THEN (SELECT count(*) FROM il_private.placement_candidates WHERE placement IS NULL) END,
 'partnerships',CASE WHEN user_role='company' OR school THEN (SELECT count(*) FROM public.companies c
 WHERE (school OR c.company_id=me.company_id) AND c.is_active AND c.moa_end BETWEEN public.internlink_today() AND public.internlink_today()+30) END
 )), 'assignments',CASE WHEN user_role='supervisor' THEN coalesce((
 SELECT jsonb_agg(jsonb_build_object('id',o.opportunity_id,'title',o.title,'status',o.status,'company',o.company_name,
 'available',o.available,'slots',o.available_slots,'deadline',o.application_deadline) ORDER BY o.opportunity_id DESC)
 FROM il_private.report_postings o JOIN public.internship_opportunities j USING(opportunity_id)
 WHERE j.supervisor_id=me.staff_id AND j.company_id=me.company_id),'[]'::jsonb) ELSE '[]'::jsonb END)
 FROM me
$$;

CREATE FUNCTION public.il_save_account(actor_id integer,request_id uuid,command jsonb)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET timezone='UTC' AS $$
DECLARE
 first_value text:=btrim($3->>'first');
 last_value text:=btrim($3->>'last');
 prefs jsonb:=$3->'preferences';
 previous bytea;
 fingerprint bytea:=sha256(convert_to($3::text,'UTF8'));
BEGIN
 SET LOCAL lock_timeout='3s';
 PERFORM 1 FROM public.users WHERE user_id=$1 AND account_status='active' AND auth_user_id IS NOT NULL AND NOT must_change_password FOR UPDATE;
 IF NOT FOUND THEN RAISE insufficient_privilege;END IF;
 SELECT r.digest INTO previous FROM il_private.account_receipts r WHERE r.actor_id=$1 AND r.request_id=$2;
 IF FOUND THEN
  IF previous IS DISTINCT FROM fingerprint THEN RAISE unique_violation;END IF;
  RETURN true;
 END IF;
 IF NOT EXISTS(SELECT FROM il_private.account_scope WHERE user_id=$1 AND version=$3->>'version') THEN RAISE serialization_failure;END IF;
 IF NOT coalesce(jsonb_typeof($3)='object' AND ($3-ARRAY['first','last','preferences','version'])='{}'
 AND jsonb_typeof($3->'first')='string' AND jsonb_typeof($3->'last')='string'
 AND length(first_value)<=100 AND length(last_value)<=100 AND first_value ~ '[^[:space:]]' AND last_value ~ '[^[:space:]]'
 AND first_value !~ '[[:cntrl:]]' AND last_value !~ '[[:cntrl:]]' AND jsonb_typeof(prefs)='object'
 AND prefs ?& ARRAY['documents','evaluations','progress','partnerships','applications']
 AND (prefs-ARRAY['documents','evaluations','progress','partnerships','applications'])='{}'
 AND NOT EXISTS(SELECT FROM jsonb_each(prefs) WHERE jsonb_typeof(value)<>'boolean'),false) THEN RAISE check_violation;END IF;
 UPDATE public.users SET first_name=first_value,last_name=last_value WHERE user_id=$1 AND
 (first_name,last_name) IS DISTINCT FROM (first_value,last_value);
 INSERT INTO il_private.account_preferences(user_id,preferences) VALUES($1,prefs)
 ON CONFLICT(user_id) DO UPDATE SET preferences=excluded.preferences,revision=gen_random_uuid();
 INSERT INTO il_private.account_receipts VALUES($1,$2,fingerprint);
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.il_account(integer),public.il_save_account(integer,uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.il_account(integer),public.il_save_account(integer,uuid,jsonb) TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
