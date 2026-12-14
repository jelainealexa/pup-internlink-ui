-- Apply after completion.sql. All analytics reads use the verified application user ID.
BEGIN;
SET LOCAL lock_timeout='3s';
CREATE VIEW il_private.report_postings AS
 SELECT o.opportunity_id,o.company_id,o.company_name,o.title,o.created_at,o.application_deadline,
 o.slots,o.accepted_count,o.available_slots,o.opp_status,
 CASE WHEN o.opp_status='active' AND o.available_slots<=0 THEN 'filled'
 ELSE o.opp_status::text END AS status,
 coalesce(o.opp_status='active' AND o.available_slots>0 AND c.is_active
 AND public.internlink_today() BETWEEN c.moa_start AND c.moa_end
 AND (o.application_deadline IS NULL OR o.application_deadline>=public.internlink_today()),false) AS available
 FROM public.v_opportunity_list o JOIN public.companies c USING(company_id);

CREATE VIEW il_private.report_placements AS
 SELECT p.placement_id,p.placement_status,p.start_date,p.end_date,p.supervisor_id,p.adviser_id,
 p.required_hours,p.hours_approved_at,p.confirmed_at,o.company_id,o.company_name,o.title,
 a.student_no,concat_ws(' ',s.first_name,s.last_name) AS student,s.program_code,
 h.hours_rendered,h.approved_hours,h.remaining_hours,h.completion_percentage,
 cert.number,cert.issue_date
 FROM public.internship_placements p JOIN public.applications a USING(application_id)
 JOIN public.v_students s USING(student_no) JOIN il_private.report_postings o USING(opportunity_id)
 JOIN public.v_placement_hours h USING(placement_id)
 LEFT JOIN il_private.certificates cert USING(placement_id);
REVOKE ALL ON il_private.report_postings,il_private.report_placements FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.il_metrics(actor_id integer)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog SET timezone='Asia/Manila' AS $$
 WITH actor AS (
 SELECT u.user_id,u.user_role,f.faculty_no,coalesce(f.is_coordinator,false) AS school,m.company_id
 FROM public.users u LEFT JOIN public.faculties f ON u.user_role='faculty' AND f.user_id=u.user_id
 LEFT JOIN public.company_staff m ON u.user_role='company' AND m.user_id=u.user_id AND m.user_role='company'
 WHERE u.user_id=$1 AND u.account_status='active' AND NOT u.must_change_password AND u.auth_user_id IS NOT NULL
 ), scoped AS (
 SELECT item,(item->>'id')::int AS id FROM jsonb_array_elements(public.il_placements($1)->'placements') item
 ), active AS (SELECT * FROM scoped WHERE item->>'status'='active')
 SELECT jsonb_build_object('active',(SELECT count(*) FROM active),
 'completed',(SELECT count(*) FROM scoped WHERE item->>'status'='completed'))
 || CASE WHEN user_role='company' OR school THEN
 (SELECT jsonb_build_object('postings',count(*) FILTER(WHERE o.opp_status='active'),
 'available',count(*) FILTER(WHERE o.available),
 'applications',(SELECT count(*) FROM public.applications a JOIN public.internship_opportunities j USING(opportunity_id)
 WHERE (actor.school OR j.company_id=actor.company_id) AND a.application_status='pending'))
 FROM il_private.report_postings o WHERE actor.school OR o.company_id=actor.company_id)
 ELSE '{}'::jsonb END
 || CASE WHEN school OR user_role='faculty' THEN
 jsonb_build_object('students',(SELECT count(*) FROM public.v_students s WHERE actor.school OR s.adviser_id=actor.faculty_no))
 ELSE '{}'::jsonb END
 || CASE WHEN user_role='faculty' AND NOT school THEN
 jsonb_build_object('documents',(SELECT count(*) FROM il_private.review_scope WHERE actor=$1 AND kind='requirement' AND status='pending'))
 ELSE '{}'::jsonb END
 || CASE WHEN user_role IN ('faculty','supervisor') THEN
 jsonb_build_object('pending',(SELECT count(*) FROM active a JOIN public.progress_reports r ON r.placement_id=a.id WHERE r.report_status='pending'),
 'evaluations',(SELECT coalesce(sum(CASE WHEN school OR user_role='supervisor' THEN (NOT (item->>'companyEvaluated')::boolean)::int ELSE 0 END
 + CASE WHEN user_role='faculty' THEN (NOT (item->>'facultyEvaluated')::boolean)::int ELSE 0 END),0) FROM active))
 WHEN user_role='student' THEN jsonb_build_object(
 'rendered',coalesce((SELECT sum((item->>'rendered')::numeric) FROM active),0),
 'approved',coalesce((SELECT sum((item->>'approved')::numeric) FROM active),0),
 'remaining',coalesce((SELECT sum((item->>'remaining')::numeric) FROM active),0))
 ELSE '{}'::jsonb END FROM actor
$$;

CREATE FUNCTION public.il_report(actor_id integer,category text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog SET timezone='Asia/Manila' AS $$
DECLARE rows_data jsonb;
BEGIN
 IF NOT EXISTS(SELECT FROM public.users u JOIN public.faculties f USING(user_id) WHERE u.user_id=$1
 AND u.account_status='active' AND u.user_role='faculty' AND f.is_coordinator AND u.auth_user_id IS NOT NULL
 AND NOT u.must_change_password) THEN RAISE insufficient_privilege;END IF;
 CASE $2
 WHEN 'Students' THEN
 SELECT jsonb_agg(jsonb_build_array(s.student_no,concat_ws(' ',u.first_name,u.last_name),u.email,s.program_code,
 s.year_level,s.section,u.account_status,s.pre_registered_at::date,
 (SELECT count(*) FROM il_private.report_placements p WHERE p.student_no=s.student_no AND p.placement_status='completed'))
 ORDER BY s.student_no) INTO rows_data FROM public.students s JOIN public.users u USING(user_id);
 WHEN 'Industry Partners' THEN
 SELECT jsonb_agg(jsonb_build_array(c.company_id,c.company_name,c.partnership_status,c.moa_start,c.moa_end,c.moa_status,
 stats.active,stats.completed,stats.terminated)
 ORDER BY c.company_name,c.company_id) INTO rows_data
 FROM public.v_company_partnership c CROSS JOIN LATERAL (
 SELECT count(*) FILTER(WHERE placement_status='active') AS active,
 count(*) FILTER(WHERE placement_status='completed') AS completed,
 count(*) FILTER(WHERE placement_status='terminated') AS terminated
 FROM public.internship_placements p JOIN public.applications a USING(application_id)
 JOIN public.internship_opportunities o USING(opportunity_id) WHERE o.company_id=c.company_id) stats;
 WHEN 'Opportunities' THEN
 SELECT jsonb_agg(jsonb_build_array(opportunity_id,company_id,company_name,title,status,created_at::date,
 application_deadline,slots,accepted_count,available_slots,CASE WHEN available THEN 'Yes' ELSE 'No' END,opp_status)
 ORDER BY opportunity_id DESC) INTO rows_data FROM il_private.report_postings;
 WHEN 'Applications' THEN
 SELECT jsonb_agg(jsonb_build_array(a.application_id,s.student_no,concat_ws(' ',s.first_name,s.last_name),o.company_id,
 o.company_name,o.title,a.application_status,a.date_applied::date,a.decided_at::date)
 ORDER BY a.application_id DESC) INTO rows_data FROM public.applications a
 JOIN public.v_students s USING(student_no) JOIN il_private.report_postings o USING(opportunity_id);
 WHEN 'Placements','Progress' THEN
 SELECT jsonb_agg(jsonb_build_array(p.placement_id,p.student_no,p.student,p.program_code,p.company_id,p.company_name,
 p.title,p.placement_status,p.start_date,p.end_date,p.required_hours,p.hours_rendered,p.approved_hours,
 p.remaining_hours,p.completion_percentage,p.hours_approved_at::date,p.confirmed_at::date,p.number,p.issue_date)
 || CASE WHEN $2='Progress' THEN jsonb_build_array(
 (SELECT count(*) FROM public.progress_reports r WHERE r.placement_id=p.placement_id AND r.report_status='pending'),
 (SELECT count(*) FROM public.evaluations e WHERE e.placement_id=p.placement_id)) ELSE '[]'::jsonb END
 ORDER BY p.placement_id DESC) INTO rows_data FROM il_private.report_placements p;
 WHEN 'Evaluations' THEN
 SELECT jsonb_agg(jsonb_build_array(p.placement_id,p.student_no,p.student,p.company_id,p.company_name,p.start_date,
 k.kind,CASE WHEN e.evaluation_id IS NOT NULL THEN 'submitted' WHEN p.placement_status='terminated' THEN 'cancelled' ELSE 'pending' END,
 e.score,e.comments,e.date_evaluated,p.placement_status)
 ORDER BY p.placement_id DESC,k.kind) INTO rows_data FROM il_private.report_placements p
 CROSS JOIN (VALUES('company'),('adviser')) k(kind)
 LEFT JOIN public.evaluations e ON e.placement_id=p.placement_id AND e.evaluation_type::text=k.kind;
 ELSE RAISE check_violation;
 END CASE;
 RETURN jsonb_build_object('category',$2,'generatedAt',statement_timestamp(),'rows',coalesce(rows_data,'[]'));
END $$;
REVOKE ALL ON FUNCTION public.il_report(integer,text),public.il_metrics(integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.il_report(integer,text),public.il_metrics(integer) TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
