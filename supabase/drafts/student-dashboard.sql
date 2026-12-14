-- Incremental, after student-registration and student-activation-metadata.
BEGIN;
SET LOCAL lock_timeout='3s';
CREATE TABLE il_private.student_actions(
 actor_id integer NOT NULL, request_id uuid NOT NULL, command jsonb NOT NULL,
 result_id integer NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(actor_id,request_id)
);
CREATE TABLE il_private.submission_history(
 submission_id integer NOT NULL, archived_at timestamptz NOT NULL DEFAULT now(),
 snapshot jsonb NOT NULL
);
REVOKE ALL ON il_private.student_actions,il_private.submission_history FROM PUBLIC,anon,authenticated;
ALTER TABLE il_private.student_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE il_private.submission_history ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.il_student_dashboard(actor_id integer)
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
   'location',o.location,'mode',o.work_mode,'hours',o.required_hours,'slots',o.available_slots,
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

CREATE FUNCTION public.il_student_action(actor_id integer,request_id uuid,command jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
 st public.students%rowtype;
 prev public.student_submissions%rowtype;
 receipt il_private.student_actions%rowtype;
 target integer:=($3->>'id')::integer;
 ver timestamptz:=($3->>'version')::timestamptz;
 result integer;
 object_key text:=$3->>'object';
BEGIN
 SET LOCAL lock_timeout='3s';
 SELECT s.* INTO st FROM public.students s JOIN public.users u USING(user_id)
 WHERE u.user_id=$1 AND u.user_role='student' AND u.account_status='active'
 AND NOT u.must_change_password AND u.auth_user_id IS NOT NULL FOR UPDATE OF s FOR SHARE OF u;
 IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
 SELECT * INTO receipt FROM il_private.student_actions r WHERE r.actor_id=$1 AND r.request_id=$2;
 IF FOUND THEN
   IF receipt.command IS DISTINCT FROM $3 THEN RAISE unique_violation; END IF;
   RETURN receipt.result_id;
 END IF;
 IF $3->>'type'='apply' THEN
   PERFORM 1 FROM public.internship_opportunities o JOIN public.companies c USING(company_id)
    WHERE o.opportunity_id=target AND o.updated_at=ver AND o.opp_status='active'
    AND (o.application_deadline IS NULL OR o.application_deadline>=public.internlink_today())
    AND c.is_active AND public.internlink_today() BETWEEN c.moa_start AND c.moa_end
    FOR UPDATE OF o FOR SHARE OF c;
   IF NOT FOUND THEN RAISE serialization_failure; END IF;
   IF NOT EXISTS(SELECT FROM public.v_opportunity_slots WHERE opportunity_id=target AND available_slots>0)
   THEN RAISE check_violation; END IF;
   -- Existing eligibility, program, document and agreement triggers run on insert.
   INSERT INTO public.applications(student_no,opportunity_id,application_status)
   VALUES(st.student_no,target,'pending') RETURNING application_id INTO result;
 ELSIF $3->>'type'='submit' THEN
   IF object_key IS NULL OR object_key !~ ('^students/'||$1||'/'||target||'/'||$2||'-[0-9a-f]{64}[.](pdf|txt|png|jpg)$')
   OR NOT EXISTS(SELECT FROM storage.objects WHERE bucket_id='requirements' AND name=object_key)
   THEN RAISE check_violation; END IF;
   SELECT * INTO prev FROM public.student_submissions
   WHERE student_no=st.student_no AND requirement_id=target FOR UPDATE;
   IF FOUND THEN
     IF prev.submission_status<>'rejected' OR prev.updated_at IS DISTINCT FROM ver OR ver IS NULL
     THEN RAISE serialization_failure; END IF;
     INSERT INTO il_private.submission_history(submission_id,snapshot) VALUES(prev.submission_id,to_jsonb(prev));
     UPDATE public.student_submissions SET file_path=object_key,submission_status='pending',
       remarks=NULL,reviewed_by=NULL,reviewed_at=NULL,date_submitted=public.internlink_today()
       WHERE submission_id=prev.submission_id RETURNING submission_id INTO result;
   ELSE
     IF ver IS NOT NULL THEN RAISE serialization_failure; END IF;
     INSERT INTO public.student_submissions(student_no,requirement_id,file_path,submission_status)
     VALUES(st.student_no,target,object_key,'pending') RETURNING submission_id INTO result;
   END IF;
 ELSE RAISE check_violation;
 END IF;
 INSERT INTO il_private.student_actions(actor_id,request_id,command,result_id) VALUES($1,$2,$3,result);
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.il_student_dashboard(integer), public.il_student_action(integer,uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.il_student_dashboard(integer), public.il_student_action(integer,uuid,jsonb) TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
