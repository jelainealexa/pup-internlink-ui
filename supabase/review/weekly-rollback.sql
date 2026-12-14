-- Shared mock fixtures only. Run the entire file in one session after weekly.sql.
-- Requires the synthetic BSIT enrollment and Sample Industry Partner with no test placement.
BEGIN;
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
INSERT INTO public.student_submissions(student_no,requirement_id,file_path,submission_status,reviewed_by,reviewed_at)
 SELECT '2099-95816-MN-0',requirement_id,'attendance-fixture-91517','accepted','SYN-F002',now()
 FROM public.requirements WHERE phase='before' AND is_mandatory;
 INSERT INTO public.applications(student_no,opportunity_id,application_status,decided_by,decided_at)
 SELECT '2099-95816-MN-0',o.opportunity_id,'accepted',s.staff_id,now()
 FROM public.internship_opportunities o JOIN public.company_staff s USING(company_id)
 WHERE o.title='Attendance fixture 91517' AND s.user_role='company';
INSERT INTO public.internship_placements(application_id,adviser_id,supervisor_id,start_date,end_date,required_hours)
SELECT a.application_id,'SYN-F002',o.supervisor_id,public.internlink_today()-10,public.internlink_today()+30,400
FROM public.applications a JOIN public.internship_opportunities o USING(opportunity_id)
WHERE o.title='Attendance fixture 91517';
DO $test$
DECLARE
 stu int:=(select user_id from public.users where email='student@example.test');
 other_stu int:=(select user_id from public.users where email='student2@example.test');
 sup int:=(select user_id from public.users where email='supervisor@example.test');
 other_sup int:=(select user_id from public.users where email='supervisor2@example.test');
 pid int:=(select p.placement_id from public.internship_placements p join public.applications a using(application_id) join public.internship_opportunities o using(opportunity_id) where o.title='Attendance fixture 91517');
 req uuid:=gen_random_uuid();
 cmd jsonb:=jsonb_build_object('type','log','placement',pid,'date',public.internlink_today()-1,'start','08:00','finish','17:00','pause',60,'activity','Synthetic daily tasks');
 rec jsonb;
 review jsonb;

 adviser int:=(select user_id from public.faculties where faculty_no='SYN-F002');
 monday date:=date_trunc('week',public.internlink_today()-1)::date;
BEGIN
 PERFORM public.il_write_attendance(stu,req,cmd);
 SELECT value INTO STRICT rec FROM jsonb_array_elements(public.il_weekly(stu)->'weeks') WHERE (value->>'placement')::int=pid;
 IF (rec->>'hours')::numeric<>8 OR rec->>'week'<>monday::text THEN RAISE EXCEPTION 'week'; END IF;
 cmd:=jsonb_build_object('type','submit','placement',pid,'week',monday,'text','Synthetic weekly summary','version',rec->'version');
 BEGIN PERFORM public.il_write_weekly(other_stu,req,cmd);RAISE EXCEPTION 'student';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 PERFORM public.il_write_weekly(stu,req,cmd);
 PERFORM public.il_write_weekly(stu,req,cmd);
 BEGIN PERFORM public.il_write_weekly(stu,req,cmd||'{"text":"changed"}');RAISE EXCEPTION 'replay';EXCEPTION WHEN unique_violation THEN NULL;END;
 SELECT value INTO STRICT rec FROM jsonb_array_elements(public.il_weekly(sup)->'weeks') WHERE (value->>'placement')::int=pid;
 review:=cmd||jsonb_build_object('type','review','decision','rejected','text','Clarify','version',rec->'version');
 BEGIN PERFORM public.il_write_weekly(other_sup,req,review);RAISE EXCEPTION 'supervisor';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 BEGIN PERFORM public.il_write_weekly(sup,req,review||'{"type":"remark"}');RAISE EXCEPTION 'faculty';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 PERFORM public.il_write_weekly(adviser,req,cmd||jsonb_build_object('type','remark','text','Check next milestone','version',rec->'version'));
 BEGIN PERFORM public.il_write_weekly(sup,req,review);RAISE EXCEPTION 'stale';EXCEPTION WHEN serialization_failure THEN NULL;END;
 SELECT value INTO STRICT rec FROM jsonb_array_elements(public.il_weekly(sup)->'weeks') WHERE (value->>'placement')::int=pid;
 IF rec->>'status'<>'pending' THEN RAISE EXCEPTION 'independent'; END IF;
 PERFORM public.il_write_weekly(sup,req,review||jsonb_build_object('version',rec->'version'));
 SELECT value INTO STRICT rec FROM jsonb_array_elements(public.il_weekly(stu)->'weeks') WHERE (value->>'placement')::int=pid;
 PERFORM public.il_write_weekly(stu,gen_random_uuid(),cmd||jsonb_build_object('version',rec->'version','text','Revised tasks'));
 SELECT value INTO STRICT rec FROM jsonb_array_elements(public.il_weekly(sup)->'weeks') WHERE (value->>'placement')::int=pid;
 PERFORM public.il_write_weekly(sup,gen_random_uuid(),review||jsonb_build_object('version',rec->'version','decision','approved','text','Good'));
 SELECT value INTO STRICT rec FROM jsonb_array_elements(public.il_weekly(adviser)->'weeks') WHERE (value->>'placement')::int=pid;
 IF rec->>'status'<>'approved' OR jsonb_array_length(rec->'events')<>5 OR rec->'events'->1->>'text'<>'Check next milestone' THEN RAISE EXCEPTION 'history'; END IF;
 BEGIN PERFORM public.il_write_weekly(stu,gen_random_uuid(),cmd||jsonb_build_object('version',rec->'version'));RAISE EXCEPTION 'locked';EXCEPTION WHEN serialization_failure THEN NULL;END;
 IF NOT EXISTS(SELECT FROM public.v_placement_hours WHERE placement_id=pid AND hours_rendered=8 AND approved_hours=0 AND remaining_hours=400) THEN RAISE EXCEPTION 'double count'; END IF;
END $test$;
ROLLBACK;
