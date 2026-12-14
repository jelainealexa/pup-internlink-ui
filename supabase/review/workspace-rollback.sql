-- Shared mock fixtures only. Run the entire file in one session after workspace.sql.
-- Requires the synthetic BSIT enrollment and Sample Industry Partner with no test placement.
BEGIN;
SET LOCAL jit=off;
SET LOCAL lock_timeout='3s';
DO $guard$
BEGIN
 IF EXISTS (SELECT FROM public.internship_opportunities WHERE title='Attendance fixture 91517')
 OR EXISTS (SELECT FROM public.student_submissions WHERE file_path='attendance-fixture-91517')
 THEN RAISE EXCEPTION 'Attendance test fixture already present'; END IF;
END $guard$;
INSERT INTO public.company_staff(user_id,user_role,company_id,company_position,company_department)
 SELECT u.user_id,'supervisor',c.company_id,'Test supervisor','Test' FROM public.companies c CROSS JOIN public.users u
 WHERE c.contact_email='partner-demo@example.test' AND u.email='supervisor@example.test' AND u.user_role='supervisor';
INSERT INTO public.internship_opportunities(company_id,supervisor_id,title,slots,opp_status,application_deadline,reviewed_by,required_hours,location,work_mode)
SELECT company_id,(SELECT staff_id FROM public.company_staff JOIN public.users USING(user_id) WHERE email='supervisor@example.test'),'Attendance fixture 91517',1,'active',current_date+14,(select faculty_no from public.faculties where is_coordinator limit 1),400,'Test','remote'
FROM public.companies WHERE contact_email='partner-demo@example.test' AND company_name='Sample Industry Partner';
INSERT INTO public.student_submissions(student_no,requirement_id,file_path,submission_status)
 SELECT '2099-95816-MN-0',requirement_id,'attendance-fixture-91517','pending'
 FROM public.requirements WHERE is_mandatory;
DO $test$
DECLARE
 stu int:=(select user_id from public.users where email='student@example.test');
 other_stu int:=(select user_id from public.users where email='student2@example.test');
 sup int:=(select user_id from public.users where email='supervisor@example.test');
 other_sup int:=(select user_id from public.users where email='supervisor2@example.test');
 pid int;
 req uuid:=gen_random_uuid();
 cmd jsonb:=jsonb_build_object('type','log','placement',pid,'date',public.internlink_today()-1,'start','08:00','finish','17:00','pause',60,'activity','Synthetic daily tasks');
 rec jsonb;
 review jsonb;

 adviser int:=(select user_id from public.faculties where faculty_no='SYN-F002');

 coord int:=(SELECT user_id FROM public.users WHERE email='coordinator@example.test');
 today date:=public.internlink_today();
 v text;
 company_actor int:=(SELECT user_id FROM public.users WHERE email='company@example.test');
 app_id int;
 settings jsonb;
BEGIN
 IF EXISTS(SELECT FROM pg_class WHERE relnamespace IN ('public'::regnamespace,'il_private'::regnamespace) AND relkind='r' AND NOT relrowsecurity) THEN RAISE EXCEPTION 'rls';END IF;
 IF EXISTS(SELECT FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname IN ('il_account','il_save_account') AND (has_function_privilege('anon',oid,'execute') OR has_function_privilege('authenticated',oid,'execute'))) THEN RAISE EXCEPTION 'privileges';END IF;
 rec:=public.il_account(stu);
 settings:=jsonb_build_object('first','Test','last','Learner','version',rec->'version','preferences',(rec->'preferences')||'{"progress":false}');
 BEGIN PERFORM public.il_save_account(other_stu,req,settings);RAISE EXCEPTION 'cross-account';EXCEPTION WHEN serialization_failure OR insufficient_privilege THEN NULL;END;
 BEGIN PERFORM public.il_save_account(stu,req,settings||'{"user_role":"faculty"}');RAISE EXCEPTION 'overpost';EXCEPTION WHEN check_violation THEN NULL;END;
 PERFORM public.il_save_account(stu,req,settings);
 PERFORM public.il_save_account(stu,req,settings);
 IF public.il_account(stu)->'preferences'->>'progress' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'preference';END IF;
 BEGIN PERFORM public.il_save_account(stu,req,settings||'{"first":"Other"}');RAISE EXCEPTION 'replay';EXCEPTION WHEN unique_violation THEN NULL;END;
 BEGIN PERFORM public.il_save_account(stu,gen_random_uuid(),settings);RAISE EXCEPTION 'stale';EXCEPTION WHEN serialization_failure THEN NULL;END;
 IF (public.il_account(adviser)->'alerts'->>'documents')::int<1 THEN RAISE EXCEPTION 'alerts';END IF;
 FOR rec IN SELECT value FROM jsonb_array_elements(public.il_reviews(adviser,'requirement')) WHERE value->>'number'='2099-95816-MN-0' AND value->>'status'='pending' LOOP
 PERFORM public.il_decide_review(adviser,gen_random_uuid(),jsonb_build_object('kind','requirement','decision','accepted','id',rec->'id','version',rec->'version'));
 END LOOP;
 SELECT jsonb_build_object('type','apply','id',opportunity_id,'version',updated_at) INTO STRICT rec FROM public.internship_opportunities WHERE title='Attendance fixture 91517';
 IF NOT EXISTS(SELECT FROM jsonb_array_elements(public.il_account(sup)->'assignments') WHERE value->'id'=rec->'id') THEN RAISE EXCEPTION 'posting'; END IF;
 app_id:=public.il_student_action(stu,gen_random_uuid(),rec);
 SELECT value INTO STRICT rec FROM jsonb_array_elements(public.il_reviews(company_actor,'application')) WHERE (value->>'id')::int=app_id;
 PERFORM public.il_decide_review(company_actor,gen_random_uuid(),jsonb_build_object('kind','application','decision','accepted','id',app_id,'version',rec->'version'));
 SELECT version INTO STRICT v FROM il_private.placement_candidates WHERE id=app_id;
 pid:=public.il_write_placement(coord,gen_random_uuid(),jsonb_build_object('type','create','id',app_id,'version',v,'hours',8,'start',today-10,'end',today+30));
 cmd:=cmd||jsonb_build_object('placement',pid);
 IF (public.il_metrics(stu)->>'active')::int IS DISTINCT FROM 1 OR
 (public.il_metrics(sup)->>'evaluations')::int IS DISTINCT FROM 1 OR
 (public.il_metrics(adviser)->>'evaluations')::int IS DISTINCT FROM 1 OR
 (public.il_metrics(coord)->>'evaluations')::int<2 OR
 (public.il_metrics(other_stu)->>'active')::int IS DISTINCT FROM 0 THEN RAISE EXCEPTION 'dashboard scope';END IF;
 IF EXISTS(SELECT FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname IN ('il_completion','il_write_completion') AND (has_function_privilege('anon',oid,'execute') OR has_function_privilege('authenticated',oid,'execute'))) THEN RAISE EXCEPTION 'grants';END IF;
 PERFORM public.il_write_attendance(stu,req,cmd);
 SELECT version INTO STRICT v FROM il_private.completion_state WHERE id=pid;
 cmd:=jsonb_build_object('placement',pid,'version',v,'type','approve');
 BEGIN PERFORM public.il_write_completion(sup,req,cmd);RAISE EXCEPTION 'early';EXCEPTION WHEN check_violation THEN NULL;END;
 SELECT value INTO STRICT rec FROM jsonb_array_elements(public.il_attendance(sup)->'records') WHERE (value->>'placement')::int=pid;
 PERFORM public.il_write_attendance(sup,gen_random_uuid(),jsonb_build_object('type','review','placement',pid,'id',rec->'id','version',rec->'version','decision','approved','remarks','Verified'));
 BEGIN PERFORM public.il_write_completion(sup,req,cmd);RAISE EXCEPTION 'stale';EXCEPTION WHEN serialization_failure THEN NULL;END;
 SELECT value INTO STRICT rec FROM jsonb_array_elements(public.il_weekly(stu)->'weeks') WHERE (value->>'placement')::int=pid;
 PERFORM public.il_write_weekly(stu,gen_random_uuid(),jsonb_build_object('placement',pid,'type','submit','week',rec->'week','version',rec->'version','text','Summary'));
 SELECT value INTO STRICT rec FROM jsonb_array_elements(public.il_weekly(sup)->'weeks') WHERE (value->>'placement')::int=pid;
 PERFORM public.il_write_weekly(sup,gen_random_uuid(),jsonb_build_object('placement',pid,'type','review','week',rec->'week','version',rec->'version','text','Verified','decision','approved'));
 SELECT version INTO v FROM il_private.completion_state WHERE id=pid;
 cmd:=cmd||jsonb_build_object('version',v);
 BEGIN PERFORM public.il_write_completion(other_sup,req,cmd);RAISE EXCEPTION 'wrong supervisor';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 BEGIN PERFORM public.il_write_completion(adviser,req,cmd);RAISE EXCEPTION 'faculty hours';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 PERFORM public.il_write_completion(sup,req,cmd);
 PERFORM public.il_write_completion(sup,req,cmd);
 SELECT version INTO v FROM il_private.completion_state WHERE id=pid;
 cmd:=cmd||jsonb_build_object('type','complete','version',v);
 BEGIN PERFORM public.il_write_completion(adviser,req,cmd);RAISE EXCEPTION 'missing evaluations';EXCEPTION WHEN check_violation THEN NULL;END;
 cmd:=cmd||jsonb_build_object('type','evaluate','date',today,'score',90,'comments','Synthetic performance');
 BEGIN PERFORM public.il_write_completion(sup,gen_random_uuid(),cmd||'{"score":0}');RAISE EXCEPTION 'bad score';EXCEPTION WHEN check_violation THEN NULL;END;
 BEGIN PERFORM public.il_write_completion(stu,req,cmd);RAISE EXCEPTION 'self';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 PERFORM public.il_write_completion(sup,gen_random_uuid(),cmd);
 SELECT version INTO v FROM il_private.completion_state WHERE id=pid;
 cmd:=cmd||jsonb_build_object('version',v);
 BEGIN PERFORM public.il_write_completion(sup,gen_random_uuid(),cmd);RAISE EXCEPTION 'repeat';EXCEPTION WHEN unique_violation THEN NULL;END;
 PERFORM public.il_write_completion(adviser,req,cmd||'{"score":95,"comments":"Synthetic academic"}');
 SELECT value INTO STRICT rec FROM jsonb_array_elements(public.il_completion(stu)->'placements') WHERE (value->>'id')::int=pid;
 IF rec->'results'<>'[]'::jsonb THEN RAISE EXCEPTION 'leak';END IF;
 IF EXISTS(SELECT FROM jsonb_array_elements(public.il_completion(other_stu)->'placements') WHERE (value->>'id')::int=pid) THEN RAISE EXCEPTION 'scope';END IF;
 UPDATE il_private.placement_events SET mandatory_ids=array_append(mandatory_ids,-1) WHERE placement_id=pid;
 SELECT version INTO v FROM il_private.completion_state WHERE id=pid;
 cmd:=jsonb_build_object('placement',pid,'type','complete','version',v);
 BEGIN PERFORM public.il_write_completion(adviser,gen_random_uuid(),cmd);RAISE EXCEPTION 'missing requirement';EXCEPTION WHEN check_violation THEN NULL;END;
 UPDATE il_private.placement_events SET mandatory_ids=array_remove(mandatory_ids,-1) WHERE placement_id=pid;
 SELECT version INTO v FROM il_private.completion_state WHERE id=pid;
 cmd:=cmd||jsonb_build_object('version',v);
 BEGIN PERFORM public.il_write_completion(coord,req,cmd);RAISE EXCEPTION 'coordinator completion';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 PERFORM public.il_write_completion(adviser,gen_random_uuid(),cmd);
 SELECT value INTO STRICT rec FROM jsonb_array_elements(public.il_completion(stu)->'placements') WHERE (value->>'id')::int=pid;
 IF jsonb_array_length(rec->'results')<>2 OR rec->>'status'<>'completed' THEN RAISE EXCEPTION 'visibility'; END IF;
 cmd:=jsonb_build_object('type','certificate','placement',pid,'version',rec->'version','date',today,'number','SYN-TEST-91517');
 BEGIN PERFORM public.il_write_completion(coord,req,cmd||jsonb_build_object('date',today-1));RAISE EXCEPTION 'early issue';EXCEPTION WHEN check_violation THEN NULL;END;
 PERFORM public.il_write_completion(coord,req,cmd);
 IF NOT EXISTS(SELECT FROM il_private.certificates WHERE placement_id=pid AND number='SYN-TEST-91517') THEN RAISE EXCEPTION 'certificate';END IF;
 IF (public.il_metrics(stu)->>'completed')::int IS DISTINCT FROM 1 THEN RAISE EXCEPTION 'completion';END IF;
 IF (public.il_metrics((SELECT user_id FROM public.users WHERE email='company@example.test'))->>'completed')::int<1 THEN RAISE EXCEPTION 'company';END IF;
 BEGIN PERFORM public.il_report(adviser,'Students');RAISE EXCEPTION 'report access';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 FOREACH v IN ARRAY ARRAY['Students','Industry Partners','Opportunities','Applications','Placements','Progress','Evaluations'] LOOP
 rec:=public.il_report(coord,v);
 IF jsonb_array_length(rec->'rows')=0 THEN RAISE EXCEPTION 'empty report %',v;END IF;
 END LOOP;
 SELECT value INTO STRICT rec FROM jsonb_array_elements(public.il_report(coord,'Progress')->'rows') WHERE (value->>0)::int=pid;
 IF rec->>7<>'completed' OR (rec->>12)::numeric<>8 OR rec->>17<>'SYN-TEST-91517' OR (rec->>20)::int<>2 THEN RAISE EXCEPTION 'progress';END IF;
 IF (SELECT count(*) FROM jsonb_array_elements(public.il_report(coord,'Evaluations')->'rows') WHERE (value->>0)::int=pid AND value->>7='submitted')<>2 THEN RAISE EXCEPTION 'scores';END IF;
END $test$;
ROLLBACK;
