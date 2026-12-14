-- Apply once after student-registration.sql. Auth can supply app metadata
-- in a second statement. Reuse the same atomic ticket and profile checks.
BEGIN;
SET LOCAL lock_timeout = '3s';
CREATE TRIGGER il_student_activation_metadata
AFTER UPDATE OF raw_app_meta_data ON auth.users
FOR EACH ROW WHEN (
  NEW.raw_app_meta_data ? 'il_ticket'
  AND NOT coalesce(OLD.raw_app_meta_data ? 'il_ticket', false)
)
EXECUTE FUNCTION il_private.activate_student();
COMMIT;
