-- Metadata only. Inspect locally before sharing output.
BEGIN TRANSACTION READ ONLY;

SELECT table_name, column_name, data_type, udt_name, is_nullable,
       character_maximum_length, numeric_precision, numeric_scale, is_identity
FROM information_schema.columns
WHERE table_schema = 'public'
ORDER BY table_name, ordinal_position;

SELECT c.relname AS relation, con.conname, con.convalidated,
       pg_get_constraintdef(con.oid) AS definition
FROM pg_constraint con JOIN pg_class c ON c.oid = con.conrelid
WHERE c.relnamespace = 'public'::regnamespace
ORDER BY 1, 2;

SELECT tablename, indexname, indexdef FROM pg_indexes
WHERE schemaname = 'public' ORDER BY 1, 2;

SELECT relname, relrowsecurity, relforcerowsecurity, reloptions
FROM pg_class WHERE relnamespace = 'public'::regnamespace
AND relkind IN ('r','p','v','m') ORDER BY 1;

SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies WHERE schemaname IN ('public','storage') ORDER BY 1, 2, 3;

SELECT table_schema, table_name, grantee, privilege_type
FROM information_schema.table_privileges
WHERE table_schema IN ('public','storage')
AND grantee IN ('anon','authenticated','PUBLIC') ORDER BY 1, 2, 3, 4;

SELECT c.relname, t.tgname, t.tgenabled, pg_get_triggerdef(t.oid)
FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
WHERE NOT t.tgisinternal AND c.relnamespace = 'public'::regnamespace
ORDER BY 1, 2;

SELECT p.oid::regprocedure AS routine, p.prosecdef AS security_definer,
       has_function_privilege('anon',p.oid,'EXECUTE') AS anon_execute,
       has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_execute
FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace ORDER BY 1;

SELECT viewname, definition FROM pg_views
WHERE schemaname = 'public' AND viewname IN
('v_opportunity_slots','v_opportunity_list','v_placement_hours');

ROLLBACK;
