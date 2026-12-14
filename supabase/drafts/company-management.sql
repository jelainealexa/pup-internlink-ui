-- Local staging candidate. Keep the 17 public domain tables unchanged.
BEGIN;
SET LOCAL lock_timeout='3s';
CREATE SCHEMA IF NOT EXISTS il_private;
REVOKE ALL ON SCHEMA il_private FROM PUBLIC,anon,authenticated;
CREATE TABLE il_private.partner_events(
 actor int REFERENCES public.users(user_id), request_id uuid, fingerprint bytea NOT NULL,
 operation text NOT NULL, result_id int NOT NULL, details jsonb NOT NULL, created_at timestamptz DEFAULT now(),
 PRIMARY KEY(actor,request_id)
);

REVOKE ALL ON il_private.partner_events FROM PUBLIC,anon,authenticated;
-- Guard content edits outside the posting form as well.
CREATE FUNCTION il_private.invalidate_posting_review() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 NEW.updated_at:=clock_timestamp();
 IF (NEW.title,NEW.opp_description,NEW.company_id,NEW.slots,NEW.required_hours,NEW.location,NEW.work_mode,NEW.application_deadline,NEW.qualifications,NEW.skills,NEW.responsibilities)
 IS DISTINCT FROM (OLD.title,OLD.opp_description,OLD.company_id,OLD.slots,OLD.required_hours,OLD.location,OLD.work_mode,OLD.application_deadline,OLD.qualifications,OLD.skills,OLD.responsibilities)
 THEN NEW.reviewed_by:=NULL; NEW.review_remarks:=NULL; NEW.opp_status:='pending_company'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER il_reset_review BEFORE UPDATE ON public.internship_opportunities FOR EACH ROW EXECUTE FUNCTION il_private.invalidate_posting_review();
CREATE FUNCTION public.il_partner_write(actor int,request_id uuid,cmd jsonb)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
 cid int:=(cmd->>'companyId')::int;
 oid int:=(cmd->>'postingId')::int;
 op text:=cmd->>'type';
 school boolean;
 faculty text;
 uid int;
 result int;
 c public.companies%ROWTYPE;
 p public.internship_opportunities%ROWTYPE;
 sid int:=(cmd->>'supervisorId')::int;
 codes text[];
 prior il_private.partner_events%ROWTYPE;
 signature bytea:=sha256(convert_to(cmd::text,'UTF8'));
 today date:=public.internlink_today();
 audit jsonb:='{}';
BEGIN
 SET LOCAL lock_timeout='3s';
 LOCK TABLE public.users,public.faculties,public.companies,public.company_staff,public.internship_opportunities IN SHARE ROW EXCLUSIVE MODE;
 SELECT u.user_role='faculty',f.faculty_no INTO school,faculty
 FROM public.users u LEFT JOIN public.faculties f ON f.user_id=u.user_id AND f.user_role='faculty'
 LEFT JOIN public.company_staff s ON s.user_id=u.user_id AND s.user_role='company'
 WHERE u.user_id=$1 AND u.account_status='active' AND NOT u.must_change_password AND u.auth_user_id IS NOT NULL
 AND ((u.user_role='faculty' AND f.is_coordinator) OR (u.user_role='company' AND s.company_id=cid));
 IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
 SELECT * INTO prior FROM il_private.partner_events e WHERE e.actor=$1 AND e.request_id=$2;
 IF FOUND THEN
   IF prior.fingerprint<>signature THEN RAISE unique_violation; END IF;
   RETURN prior.result_id;
 END IF;

 IF op='company.create' THEN
   IF NOT school OR cid IS NOT NULL THEN RAISE insufficient_privilege; END IF;
   IF (cmd->>'moaEnd')::date <= (cmd->>'moaStart')::date THEN RAISE check_violation; END IF;
   IF EXISTS(SELECT 1 FROM public.companies WHERE lower(btrim(company_name))=lower(btrim(cmd->>'name')) OR lower(btrim(contact_email))=lower(cmd->>'email')) THEN RAISE unique_violation; END IF;
   INSERT INTO public.companies(company_name,address,contact_email,contact_no,moa_start,moa_end,is_active)
   VALUES(btrim(cmd->>'name'),cmd->>'address',lower(cmd->>'email'),cmd->>'phone',(cmd->>'moaStart')::date,(cmd->>'moaEnd')::date,(cmd->>'active')::boolean)
   RETURNING company_id INTO result;
 ELSE
   SELECT * INTO c FROM public.companies WHERE company_id=cid;
   IF NOT FOUND THEN RAISE check_violation; END IF;
   IF op IN ('company.edit','agreement.edit') THEN
     IF jsonb_build_array(c.company_name,c.address,c.contact_email,c.contact_no,c.moa_start,c.moa_end,c.is_active) IS DISTINCT FROM (cmd->>'version')::jsonb THEN RAISE serialization_failure; END IF;
     IF op='agreement.edit' THEN
       IF NOT school THEN RAISE insufficient_privilege; END IF;
       IF (cmd->>'moaEnd')::date <= (cmd->>'moaStart')::date THEN RAISE check_violation; END IF;
       UPDATE public.companies SET moa_start=(cmd->>'moaStart')::date,moa_end=(cmd->>'moaEnd')::date,is_active=(cmd->>'active')::boolean WHERE company_id=cid;
     ELSE
       IF EXISTS(SELECT 1 FROM public.companies WHERE company_id<>cid AND (lower(btrim(company_name))=lower(btrim(cmd->>'name')) OR lower(btrim(contact_email))=lower(cmd->>'email'))) THEN RAISE unique_violation; END IF;
       UPDATE public.companies SET company_name=btrim(cmd->>'name'),address=cmd->>'address',contact_email=lower(cmd->>'email'),contact_no=cmd->>'phone' WHERE company_id=cid;
     END IF;
     result:=cid;
   ELSIF op='staff.create' THEN
     IF cmd->>'role' IS NULL OR cmd->>'role' NOT IN ('company','supervisor') OR
      (NOT school AND cmd->>'role'<>'supervisor') THEN RAISE insufficient_privilege; END IF;
     IF EXISTS(SELECT 1 FROM public.users WHERE lower(btrim(email))=lower(cmd->>'email'))
       OR EXISTS(SELECT 1 FROM auth.users WHERE lower(email)=lower(cmd->>'email')) THEN RAISE unique_violation; END IF;
     INSERT INTO public.users(first_name,last_name,email,user_role,account_status,must_change_password)
     VALUES(cmd->>'firstName',cmd->>'lastName',lower(cmd->>'email'),(cmd->>'role')::public.user_role,'pending',true)
     RETURNING user_id INTO uid;
     INSERT INTO public.company_staff(company_id,user_id,user_role,company_position,company_department,contact_no)
     VALUES(cid,uid,(cmd->>'role')::public.user_role,cmd->>'position',cmd->>'department',cmd->>'phone') RETURNING staff_id INTO result;

   ELSE
     IF op IN ('posting.create','posting.assign') AND NOT EXISTS(
       SELECT 1 FROM public.company_staff s JOIN public.users u USING(user_id)
       WHERE s.staff_id=sid AND s.company_id=cid AND s.user_role='supervisor' AND u.user_role='supervisor'
       AND u.account_status='active' AND u.auth_user_id IS NOT NULL AND NOT u.must_change_password)
       THEN RAISE check_violation; END IF;
     IF op='posting.create' THEN
       IF school THEN RAISE insufficient_privilege; END IF;
       SELECT ARRAY(SELECT value FROM jsonb_array_elements_text(cmd->'programCodes')) INTO codes;
       IF cardinality(codes)=0 OR cardinality(codes)<>(SELECT count(*) FROM public.programs WHERE program_code=ANY(codes)) THEN RAISE check_violation; END IF;
       result := public.create_opportunity(p_company_id=>cid,p_supervisor_id=>sid,p_title=>cmd->>'title',
        p_slots=>(cmd->>'slots')::int,p_description=>cmd->>'description',p_required_hours=>(cmd->>'hours')::int,
        p_location=>cmd->>'location',p_work_mode=>(cmd->>'mode')::public.work_mode,p_deadline=>(cmd->>'deadline')::date,
        p_program_codes=>codes,p_qualifications=>cmd->>'qualifications',p_skills=>cmd->>'skills',p_responsibilities=>cmd->>'responsibilities');
       IF result IS NULL OR NOT EXISTS(SELECT 1 FROM public.internship_opportunities
        WHERE opportunity_id=result AND company_id=cid AND supervisor_id=sid AND opp_status='pending_company'
        AND title=cmd->>'title' AND slots=(cmd->>'slots')::int)
        THEN RAISE check_violation; END IF;
       IF (SELECT count(*) FROM public.opportunity_programs WHERE opportunity_id=result)<>cardinality(codes)
       OR EXISTS(SELECT unnest(codes) EXCEPT SELECT program_code FROM public.opportunity_programs WHERE opportunity_id=result)
       THEN RAISE check_violation; END IF;
     ELSE
       SELECT * INTO p FROM public.internship_opportunities WHERE opportunity_id=oid AND company_id=cid;
       IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
       IF p.updated_at IS DISTINCT FROM (cmd->>'version')::timestamptz THEN RAISE serialization_failure; END IF;
       result:=oid;
       IF op='posting.assign' THEN
         audit:=jsonb_build_object('previous',p.supervisor_id,'assigned',sid);
         UPDATE public.internship_opportunities SET supervisor_id=sid,updated_at=clock_timestamp() WHERE opportunity_id=oid;
       ELSIF op IN ('posting.approve','posting.reject') THEN
         IF (school AND p.opp_status<>'pending_coordinator') OR (NOT school AND p.opp_status<>'pending_company') THEN RAISE insufficient_privilege; END IF;
         IF op='posting.reject' THEN
           IF NOT school THEN RAISE insufficient_privilege; END IF;
           IF nullif(btrim(cmd->>'remarks'),'') IS NULL THEN RAISE check_violation; END IF;
           UPDATE public.internship_opportunities SET opp_status='rejected',reviewed_by=faculty,review_remarks=cmd->>'remarks',updated_at=clock_timestamp() WHERE opportunity_id=oid;
         ELSIF school THEN
           UPDATE public.internship_opportunities SET opp_status='approved',reviewed_by=faculty,updated_at=clock_timestamp() WHERE opportunity_id=oid;
         ELSE
           UPDATE public.internship_opportunities SET opp_status='pending_coordinator',updated_at=clock_timestamp() WHERE opportunity_id=oid;
         END IF;
       ELSIF op='posting.activate' THEN
         IF p.opp_status NOT IN ('approved','deactivated') OR p.reviewed_by IS NULL OR c.is_active IS NOT TRUE
          OR today NOT BETWEEN c.moa_start AND c.moa_end OR p.application_deadline<today
          OR NOT EXISTS(SELECT 1 FROM public.company_staff s JOIN public.users u USING(user_id)
          WHERE s.staff_id=p.supervisor_id AND s.company_id=cid AND s.user_role='supervisor' AND u.user_role='supervisor'
          AND u.account_status='active' AND u.auth_user_id IS NOT NULL AND NOT u.must_change_password)
          THEN RAISE check_violation; END IF;
         UPDATE public.internship_opportunities SET opp_status='active',updated_at=clock_timestamp() WHERE opportunity_id=oid;
       ELSIF op='posting.deactivate' AND p.opp_status IN ('active','approved','filled') THEN
         UPDATE public.internship_opportunities SET opp_status='deactivated',updated_at=clock_timestamp() WHERE opportunity_id=oid;
       ELSE RAISE check_violation;
       END IF;
     END IF;
   END IF;
 END IF;
 INSERT INTO il_private.partner_events VALUES($1,$2,signature,op,result,audit,now());
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.il_partner_write(int,uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.il_partner_write(int,uuid,jsonb) TO service_role;
COMMIT;
