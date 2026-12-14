-- InternLink catalog review. Run this one SELECT in the project's SQL Editor.
-- Only catalog metadata. No application rows, function bodies or policy constants.
-- Export the one result row as JSON. Review identifiers before sharing.
WITH expected(name,kind) AS (
 SELECT unnest(ARRAY['users','students','faculties','company_staff','colleges','departments',
 'programs','section_assignments','companies','internship_opportunities','opportunity_programs',
 'applications','requirements','student_submissions','internship_placements','progress_reports','evaluations']), 'table'
 UNION ALL
 SELECT unnest(ARRAY['v_students','v_company_partnership','v_opportunity_list','v_opportunity_slots',
 'v_student_placement_status','v_placement_hours','v_student_visible_evaluations']), 'view'
), objects AS (
 SELECT e.name,e.kind,c.oid,c.relkind,c.relrowsecurity,c.relforcerowsecurity,c.reloptions
 FROM expected e LEFT JOIN pg_catalog.pg_class c
 ON c.relnamespace='public'::regnamespace AND c.relname=e.name
), access_report AS (
 SELECT name,kind,relkind AS actual_kind,
 CASE WHEN kind='table' THEN relrowsecurity END AS rls,
 CASE WHEN kind='table' THEN relforcerowsecurity END AS force_rls,
 CASE WHEN kind='view' THEN coalesce(reloptions && ARRAY['security_invoker=true','security_invoker=on','security_invoker=1'],false) END AS invoker,
 (SELECT jsonb_object_agg(role_name, jsonb_build_object(
 'read',has_any_column_privilege(role_name::name,o.oid,'SELECT'),
 'write',has_any_column_privilege(role_name::name,o.oid,'INSERT,UPDATE')
 OR has_table_privilege(role_name::name,o.oid,'DELETE,TRUNCATE')))
 FROM (VALUES('anon'),('authenticated'),('service_role')) roles(role_name)) AS grants
 FROM objects o
), policies AS (
 SELECT tablename AS relation,policyname,roles,cmd,permissive,
 CASE WHEN qual IS NULL THEN NULL ELSE regexp_replace(qual, '''([^'']|'''')*''', '''?''', 'g') END AS using_rule,
 CASE WHEN with_check IS NULL THEN NULL ELSE regexp_replace(with_check, '''([^'']|'''')*''', '''?''', 'g') END AS check_rule
 FROM pg_catalog.pg_policies WHERE schemaname='public' AND tablename IN (SELECT name FROM expected)
), routines AS (
 SELECT p.oid::regprocedure::text AS signature, p.proargnames AS parameters,
 pg_get_function_result(p.oid) AS result,p.prosecdef AS security_definer,
 EXISTS (SELECT 1 FROM unnest(p.proconfig) setting WHERE setting LIKE 'search_path=%') AS sets_path,
 has_function_privilege('anon',p.oid,'EXECUTE') AS anon_execute,
 has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_execute,
 has_function_privilege('service_role',p.oid,'EXECUTE') AS service_execute
 FROM pg_catalog.pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.prokind='f'
 AND (p.proname IN ('register_student','create_opportunity','internlink_today','internlink_my_user_id','internlink_my_student_no') OR left(p.proname,3)='il_')
), triggers AS (
 SELECT t.tgrelid::regclass::text AS relation,t.tgname AS trigger_name,
 t.tgenabled AS enabled,t.tgfoid::regprocedure::text AS routine,
 (t.tgtype::int & 4)<>0 AS on_insert,(t.tgtype::int & 16)<>0 AS on_update,(t.tgtype::int & 8)<>0 AS on_delete,
 p.prosecdef AS security_definer
 FROM pg_catalog.pg_trigger t JOIN pg_catalog.pg_proc p ON p.oid=t.tgfoid
 WHERE NOT t.tgisinternal AND (t.tgrelid IN (SELECT oid FROM objects) OR t.tgrelid=to_regclass('auth.users'))
), student_numbers AS (
 SELECT o.name, format_type(a.atttypid,a.atttypmod) AS column_type,
 ARRAY(SELECT DISTINCT rw.ev_class::regclass::text FROM pg_catalog.pg_depend d
 JOIN pg_catalog.pg_rewrite rw ON rw.oid=d.objid
 WHERE d.refclassid='pg_class'::regclass AND d.refobjid=o.oid
 AND d.refobjsubid=a.attnum AND d.classid='pg_rewrite'::regclass ORDER BY 1) AS dependent_views
 FROM objects o JOIN pg_catalog.pg_attribute a ON a.attrelid=o.oid
 WHERE o.kind='table' AND a.attname='student_no' AND NOT a.attisdropped
), constraints AS (
 SELECT c.conrelid::regclass::text AS relation,c.conname,c.contype,c.convalidated,
 CASE WHEN c.contype IN ('p','f','u') THEN pg_get_constraintdef(c.oid) END AS key_definition
 FROM pg_catalog.pg_constraint c WHERE c.conrelid IN (SELECT oid FROM objects)
)
SELECT jsonb_build_object(
 'format','internlink-catalog-v1',
 'objects',(SELECT jsonb_agg(to_jsonb(a) ORDER BY name) FROM access_report a),
 'policies',coalesce((SELECT jsonb_agg(to_jsonb(p) ORDER BY relation,policyname) FROM policies p),'[]'),
 'routines',coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY signature) FROM routines r),'[]'),
 'triggers',coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY relation,trigger_name) FROM triggers t),'[]'),
 'student_numbers',coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY name) FROM student_numbers s),'[]'),
 'constraints',coalesce((SELECT jsonb_agg(to_jsonb(c) ORDER BY relation,conname) FROM constraints c),'[]')
) AS catalog_review;
