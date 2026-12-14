-- Additive API so older deployments can still call il_metrics.
BEGIN;
SET LOCAL lock_timeout='4s';
CREATE OR REPLACE FUNCTION public.il_dashboard(actor_id integer)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog SET timezone='Asia/Manila' AS $$
WITH me AS (
 SELECT u.user_id,u.user_role,f.is_coordinator,m.company_id,m.staff_id
 FROM public.users u LEFT JOIN public.faculties f ON u.user_role='faculty' AND f.user_id=u.user_id
 LEFT JOIN public.company_staff m ON m.user_id=u.user_id AND m.user_role=u.user_role
 WHERE u.user_id=$1 AND u.account_status='active' AND NOT u.must_change_password AND u.auth_user_id IS NOT NULL
), mine AS (
 SELECT p FROM jsonb_array_elements(public.il_placements($1)->'placements') p
), agreements AS (
 SELECT c.*,c.is_active AND public.internlink_today() BETWEEN c.moa_start AND c.moa_end AS current_moa
 FROM public.companies c JOIN me ON me.is_coordinator OR me.company_id=c.company_id
), jobs AS (
 SELECT o.* FROM il_private.report_postings o JOIN me ON me.company_id=o.company_id
)
SELECT public.il_metrics($1) ||
CASE WHEN me.is_coordinator THEN jsonb_build_object(
 'companies',(SELECT count(*) FROM agreements WHERE current_moa),
 'expiring',(SELECT count(*) FROM agreements WHERE current_moa AND moa_end<=public.internlink_today()+30),
 'awaitingSchool',(SELECT count(*) FROM public.internship_opportunities WHERE opp_status='pending_coordinator'))
WHEN me.user_role='company' THEN
 (SELECT jsonb_build_object('totalJobs',count(*),'pendingJobs',count(*) FILTER(WHERE status IN ('pending_company','pending_coordinator')),
 'approvedJobs',count(*) FILTER(WHERE status='approved'),'slots',coalesce(sum(available_slots) FILTER(WHERE available),0)) FROM jobs)
 || (SELECT jsonb_build_object('received',count(*),'accepted',count(*) FILTER(WHERE application_status='accepted'),
 'rejected',count(*) FILTER(WHERE application_status='rejected')) FROM public.applications JOIN jobs USING(opportunity_id))
 || jsonb_build_object('assignedJobs',(SELECT count(*) FROM public.internship_opportunities WHERE company_id=me.company_id AND supervisor_id IS NOT NULL),
 'supervisors',(SELECT count(*) FROM public.company_staff s JOIN public.users u USING(user_id)
 WHERE s.company_id=me.company_id AND s.user_role='supervisor' AND u.account_status='active'),
 'agreement',(SELECT jsonb_build_object('company',company_name,'active',current_moa,'end',moa_end,'days',moa_end-public.internlink_today()) FROM agreements))
WHEN me.user_role='supervisor' THEN jsonb_build_object(
 'assigned',(SELECT count(DISTINCT a.student_no) FROM public.internship_placements ip JOIN public.applications a USING(application_id) JOIN mine ON ip.placement_id=(p->>'id')::int),
 'approvedReports',(SELECT count(*) FROM public.progress_reports r JOIN mine ON r.placement_id=(p->>'id')::int WHERE r.report_status='approved'),
 'evaluated',(SELECT count(*) FROM mine WHERE (p->>'companyEvaluated')::boolean))
WHEN me.user_role='student' THEN jsonb_build_object(
 'placement',(SELECT jsonb_build_object('id',p->'id','company',p->'company','title',p->'title','supervisor',p->'supervisor',
 'start',p->'start','end',p->'end','status',p->'status','hours',p->'hours','rendered',p->'rendered','approved',p->'approved','remaining',p->'remaining')
 FROM mine ORDER BY (p->>'status'='active') DESC,p->>'start' DESC,(p->>'id')::int DESC LIMIT 1))
ELSE '{}'::jsonb END FROM me
$$;
REVOKE ALL ON FUNCTION public.il_dashboard(integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.il_dashboard(integer) TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
