-- Local draft only. Run in staging first. A dependent view or policy
-- can block ALTER TYPE. In that case the transaction rolls back.
-- Review and recreate those dependencies with their original grants,
-- ownership and security options before applying in production.
BEGIN;
SET LOCAL lock_timeout = '3s';
DO $$
DECLARE col record;
BEGIN
 FOR col IN
 SELECT c.table_name FROM information_schema.columns c
 JOIN information_schema.tables t USING(table_schema,table_name)
 WHERE c.table_schema='public' AND c.column_name='student_no'
 AND t.table_type='BASE TABLE' AND c.data_type='character varying'
 AND c.character_maximum_length < 15
 ORDER BY c.table_name
 LOOP
 EXECUTE format('ALTER TABLE public.%I ALTER COLUMN student_no TYPE varchar(15)',col.table_name);
 END LOOP;
END $$;
COMMIT;
