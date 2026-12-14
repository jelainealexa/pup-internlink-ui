-- Apply after dashboard.sql. The server selects only the verified adviser's section rows.
BEGIN;
SET LOCAL lock_timeout='4s';
CREATE OR REPLACE VIEW public.il_student_directory WITH (security_invoker=true) AS
 SELECT s.student_no,s.first_name,s.last_name,s.email,s.program_code,s.year_level,s.section,s.adviser_id,s.account_status,
 coalesce((SELECT jsonb_agg(jsonb_build_object('id',a.application_id,'title',o.title,'company',c.company_name,
 'status',a.application_status,'date',a.date_applied,'placement',p.placement_id,'stage',p.placement_status)
 ORDER BY a.date_applied DESC,a.application_id DESC)
 FROM public.applications a JOIN public.internship_opportunities o USING(opportunity_id) JOIN public.companies c USING(company_id)
 LEFT JOIN public.internship_placements p USING(application_id) WHERE a.student_no=s.student_no),'[]'::jsonb) AS history
 FROM public.v_students s;
REVOKE ALL ON public.il_student_directory FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.il_student_directory TO service_role;
CREATE OR REPLACE FUNCTION public.il_student_dashboard(actor_id integer)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object(
  'profile',jsonb_build_object('number',s.student_no,'first',s.first_name,'last',s.last_name,
   'email',s.email,'program',s.program_code,'year',s.year_level,'section',s.section,
   'contact',s.contact_no,'adviser',nullif(concat_ws(' ',s.adviser_first_name,s.adviser_last_name),'')),
  'requirements',coalesce((select jsonb_agg(jsonb_build_object(
    'id',r.requirement_id,'name',r.requirement_name,'description',r.req_description,
    'phase',r.phase,'mandatory',r.is_mandatory,'gate',r.is_mandatory and r.phase='before' and r.required_to_apply,
    'status',d.submission_status,'date',d.date_submitted,'remarks',d.remarks,'version',d.updated_at
  ) order by r.requirement_id) from public.requirements r left join public.student_submissions d
   on d.requirement_id=r.requirement_id and d.student_no=s.student_no),'[]'::jsonb),
  'opportunities',coalesce((select jsonb_agg(jsonb_build_object(
   'id',o.opportunity_id,'title',o.title,'company',o.company_name,'description',o.opp_description,
   'skills',o.skills,'qualifications',o.qualifications,'responsibilities',o.responsibilities,
   'address',c.address,'agreementEnd',c.moa_end,'programs',coalesce(to_jsonb(o.program_codes),'[]'::jsonb),'location',o.location,'mode',o.work_mode,'hours',o.required_hours,'slots',o.available_slots,
   'deadline',o.application_deadline,'version',o.updated_at
  ) order by o.application_deadline,o.opportunity_id)
  from public.v_opportunity_list o join public.companies c using(company_id)
  where o.opp_status='active' and o.available_slots>0 and c.is_active
   and public.internlink_today() between c.moa_start and c.moa_end
   and (o.application_deadline is null or o.application_deadline>=public.internlink_today())
   and (coalesce(cardinality(o.program_codes),0)=0 or s.program_code=any(o.program_codes))),'[]'::jsonb),
  'applications',coalesce((select jsonb_agg(jsonb_build_object(
   'id',a.application_id,'posting',a.opportunity_id,'title',o.title,'company',c.company_name,
   'date',a.date_applied,'status',a.application_status,'remarks',a.decision_remarks
  ) order by a.date_applied desc,a.application_id desc)
  from public.applications a join public.internship_opportunities o using(opportunity_id)
  join public.companies c using(company_id) where a.student_no=s.student_no),'[]'::jsonb)
 )
 FROM public.v_students s JOIN public.users u ON u.user_id=s.user_id
 WHERE u.user_id=$1 AND u.user_role='student' AND u.account_status='active'
 AND NOT u.must_change_password AND u.auth_user_id IS NOT NULL
$$;


NOTIFY pgrst,'reload schema';
COMMIT;
