-- Local candidate. Compare existing constraints and PostgREST relationships
-- against the catalog audit before adapting this for a hosted migration.
-- Assumes users.user_id, faculties.faculty_no and departments.department_code
-- are primary keys. Reuse equivalent foreign keys when present.
BEGIN;
SET LOCAL lock_timeout = '3s';

CREATE UNIQUE INDEX il_user_email_ci ON public.users (lower(btrim(email)));
-- Reuse uq_faculty_user_id, uq_users_id_role, fk_faculty_users and fk_faculty_departments.

ALTER TABLE public.users ADD CONSTRAINT il_faculty_names CHECK (
  user_role <> 'faculty' OR
  (first_name IS NOT NULL AND first_name ~ '[^[:space:]]' AND
   last_name IS NOT NULL AND last_name ~ '[^[:space:]]' AND
   email IS NOT NULL AND email ~ '^[^[:space:]@]+@[^[:space:]@]+$')
);
ALTER TABLE public.faculties
  ADD CONSTRAINT il_faculty_fields CHECK (
    user_role IS NOT NULL AND user_role = 'faculty'
    AND user_id IS NOT NULL AND is_coordinator IS NOT NULL
    AND faculty_no = btrim(faculty_no)
    AND faculty_no ~ '[^[:space:]]'
    AND lower(faculty_no) NOT IN ('create', '.', '..')
    AND department_code IS NOT NULL AND department_code ~ '[^[:space:]]'
  );

-- Defense in depth for the eventual transactional account command.
-- This alone does not lock out concurrent assignment creation. Both writers
-- must serialize on the same faculty account before enabling writes.
CREATE FUNCTION public.il_check_adviser_deactivation() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
DECLARE adviser public.faculties.faculty_no%TYPE;
BEGIN
  SELECT faculty_no INTO adviser FROM public.faculties
    WHERE user_id = OLD.user_id AND NOT is_coordinator;
  IF FOUND AND (
    EXISTS (SELECT 1 FROM public.section_assignments WHERE faculty_no = adviser)
    OR EXISTS (SELECT 1 FROM public.v_students WHERE adviser_id = adviser)
    OR EXISTS (SELECT 1 FROM public.internship_placements
               WHERE adviser_id = adviser AND placement_status = 'active')
  ) THEN
    RAISE EXCEPTION 'Resolve adviser assignments before deactivation'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION public.il_check_adviser_deactivation() FROM PUBLIC;
CREATE TRIGGER il_adviser_deactivation BEFORE UPDATE OF account_status
ON public.users FOR EACH ROW
WHEN (OLD.user_role = 'faculty' AND OLD.account_status = 'active'
      AND NEW.account_status = 'inactive')
EXECUTE FUNCTION public.il_check_adviser_deactivation();
COMMIT;
