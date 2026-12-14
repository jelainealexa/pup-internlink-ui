-- Staging only. Run as the owner on the reviewed 17-table schema.
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL search_path = pg_catalog, public;
LOCK TABLE public.students, public.applications, public.student_submissions,
 public.internship_placements, public.progress_reports, public.evaluations
 IN ACCESS EXCLUSIVE MODE;

DO $migration$
DECLARE
 item record;
 body text;
 old_var constant text := 'v_student varchar(12);';
 new_var constant text := 'v_student public.students.student_no%TYPE;';
 old_check text;
 pattern constant text := '^([0-9]{12}|[0-9]{4}-[0-9]{5}-[A-Z]{2}-[0-9])$';
BEGIN
 SELECT pg_get_constraintdef(oid) INTO STRICT old_check FROM pg_constraint
 WHERE conrelid='public.students'::regclass AND conname='chk_students_no' AND convalidated;
 IF old_check = format('CHECK (((student_no)::text ~ %L::text))',pattern)
 AND (SELECT count(*) FROM information_schema.columns WHERE table_schema='public'
 AND table_name IN ('students','applications','student_submissions')
 AND column_name='student_no' AND character_maximum_length=15)=3
 AND (SELECT count(*) FROM pg_proc WHERE pronamespace='public'::regnamespace
 AND proname IN ('internlink_check_placement','internlink_check_requirements')
 AND pronargs=0 AND position(new_var in prosrc)>0)=2 THEN RETURN; END IF;
 IF old_check <> 'CHECK (((student_no)::text ~ ''^[0-9]{12}$''::text))'
 OR (SELECT count(*) FROM information_schema.columns WHERE table_schema='public'
 AND table_name IN ('students','applications','student_submissions')
 AND column_name='student_no' AND data_type='character varying' AND character_maximum_length=12)<>3
 THEN RAISE EXCEPTION 'Unexpected student number contract'; END IF;

 -- Only reconstruct the reviewed invoker views with owner and service-only grants.
 CREATE TEMP TABLE il_saved_views ON COMMIT DROP AS
 SELECT c.oid, relname, pg_get_viewdef(c.oid) AS definition, relacl,
 obj_description(c.oid,'pg_class') AS note
 FROM pg_class c WHERE relnamespace='public'::regnamespace AND relkind='v'
 AND relname IN ('v_students','v_student_placement_status','v_student_visible_evaluations')
 AND relowner=current_user::regrole AND reloptions=ARRAY['security_invoker=true'];
 IF (SELECT count(*) FROM pg_temp.il_saved_views)<>3
 OR EXISTS(SELECT FROM pg_attribute a JOIN pg_temp.il_saved_views v ON a.attrelid=v.oid
 WHERE attacl IS NOT NULL OR atthasdef OR col_description(v.oid,attnum) IS NOT NULL)
 OR EXISTS(SELECT FROM pg_trigger WHERE tgrelid IN (SELECT oid FROM pg_temp.il_saved_views))
 OR EXISTS(SELECT FROM pg_rewrite WHERE ev_class IN (SELECT oid FROM pg_temp.il_saved_views)
 AND rulename<>'_RETURN')
 THEN RAISE EXCEPTION 'Review student view dependencies'; END IF;

 CREATE TEMP TABLE il_saved_reads ON COMMIT DROP AS
 SELECT tablename,qual,obj_description(p.oid,'pg_policy') AS note
 FROM pg_policies s JOIN pg_policy p ON p.polrelid=to_regclass(format('%I.%I',schemaname,tablename))
 AND p.polname=s.policyname
 WHERE s.schemaname='public' AND policyname='internlink_read' AND cmd='SELECT'
 AND permissive='PERMISSIVE' AND roles=ARRAY['authenticated']::name[]
 AND tablename IN ('students','student_submissions','applications','internship_placements','progress_reports','evaluations')
 AND qual LIKE '%student_no%';
 IF (SELECT count(*) FROM pg_temp.il_saved_reads)<>6 THEN RAISE EXCEPTION 'Missing read policies'; END IF;
 FOR item IN SELECT * FROM pg_temp.il_saved_reads LOOP
  EXECUTE format('DROP POLICY internlink_read ON public.%I',item.tablename);
 END LOOP;
 DROP VIEW public.v_students, public.v_student_placement_status, public.v_student_visible_evaluations;

 ALTER TABLE public.students DROP CONSTRAINT chk_students_no;
 ALTER TABLE public.students ALTER COLUMN student_no TYPE varchar(15);
 ALTER TABLE public.applications ALTER COLUMN student_no TYPE varchar(15);
 ALTER TABLE public.student_submissions ALTER COLUMN student_no TYPE varchar(15);
 EXECUTE format('ALTER TABLE public.students ADD CONSTRAINT chk_students_no CHECK (student_no ~ %L)',pattern);

 FOREACH body IN ARRAY ARRAY[
  pg_get_functiondef('public.internlink_check_requirements()'::regprocedure),
  pg_get_functiondef('public.internlink_check_placement()'::regprocedure)
 ] LOOP
  IF array_length(string_to_array(body,old_var),1)<>2 THEN
   RAISE EXCEPTION 'Unexpected student trigger declaration';
  END IF;
  EXECUTE replace(body,old_var,new_var);
 END LOOP;

 FOR item IN SELECT * FROM pg_temp.il_saved_reads LOOP
  EXECUTE format('CREATE POLICY internlink_read ON public.%I FOR SELECT TO authenticated USING (%s)',item.tablename,item.qual);
  EXECUTE format('COMMENT ON POLICY internlink_read ON public.%I IS %L',item.tablename,item.note);
 END LOOP;
 FOR item IN SELECT * FROM pg_temp.il_saved_views LOOP
  EXECUTE format('CREATE VIEW public.%I WITH (security_invoker=true) AS %s',item.relname,item.definition);
  EXECUTE format('COMMENT ON VIEW public.%I IS %L',item.relname,item.note);
  EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated',item.relname);
  EXECUTE format('GRANT ALL ON public.%I TO service_role',item.relname);
  IF NOT EXISTS(SELECT FROM pg_class c WHERE c.relnamespace='public'::regnamespace
   AND c.relname=item.relname AND c.relacl @> item.relacl AND item.relacl @> c.relacl)
  THEN RAISE EXCEPTION 'View grants changed for %',item.relname; END IF;
 END LOOP;
END $migration$;
COMMIT;
