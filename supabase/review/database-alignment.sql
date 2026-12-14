-- Run as a read-only catalog review in staging. No student, credential or application rows are read.
BEGIN READ ONLY;
SELECT c.relname AS relation, c.relkind, c.relrowsecurity AS rls,
       c.reloptions AS view_options,
       has_table_privilege('anon', c.oid, 'INSERT, UPDATE, DELETE') AS anonymous_writes,
       has_table_privilege('authenticated', c.oid, 'INSERT, UPDATE, DELETE') AS signed_in_writes
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND c.relkind IN ('r','v','p') ORDER BY 1;

SELECT tablename, policyname, roles, cmd, qual, with_check
FROM pg_policies WHERE schemaname='public' ORDER BY tablename,policyname;

SELECT p.oid::regprocedure AS signature, pg_get_function_result(p.oid) AS result,
       p.prosecdef AS security_definer,
       has_function_privilege('anon',p.oid,'EXECUTE') AS anonymous_execute,
       has_function_privilege('authenticated',p.oid,'EXECUTE') AS signed_in_execute,
       has_function_privilege('service_role',p.oid,'EXECUTE') AS service_execute
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND (p.proname IN ('register_student','create_opportunity','internlink_today')
 OR left(p.proname,3)='il_') ORDER BY 1;

SELECT conrelid::regclass AS relation, conname, pg_get_constraintdef(oid) AS definition
FROM pg_constraint WHERE connamespace='public'::regnamespace ORDER BY 1,2;
SELECT tgrelid::regclass AS relation,tgname,pg_get_triggerdef(oid) AS definition
FROM pg_trigger WHERE NOT tgisinternal AND (tgrelid='auth.users'::regclass
 OR tgrelid IN (SELECT oid FROM pg_class WHERE relnamespace='public'::regnamespace)) ORDER BY 1,2;

SELECT DISTINCT src.relname AS source, a.attname, format_type(a.atttypid,a.atttypmod) AS current_type,
       target.oid::regclass AS dependent_view
FROM pg_class src JOIN pg_attribute a ON a.attrelid=src.oid
LEFT JOIN pg_depend d ON d.refclassid='pg_class'::regclass AND d.refobjid=src.oid
 AND d.refobjsubid=a.attnum AND d.classid='pg_rewrite'::regclass
LEFT JOIN pg_rewrite rw ON rw.oid=d.objid LEFT JOIN pg_class target ON target.oid=rw.ev_class
WHERE src.relnamespace='public'::regnamespace AND src.relkind='r' AND a.attname='student_no'
ORDER BY 1,4;
ROLLBACK;
