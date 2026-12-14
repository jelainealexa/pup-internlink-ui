BEGIN;
CREATE TEMP TABLE email_fixture(id uuid,email text,email_confirmed_at timestamptz) ON COMMIT DROP;
CREATE TRIGGER test_email AFTER UPDATE OF email ON email_fixture FOR EACH ROW
 EXECUTE FUNCTION il_private.sync_confirmed_email();
INSERT INTO email_fixture SELECT auth_user_id,email,now() FROM public.users WHERE email='student@example.test';
DO $$
BEGIN
 UPDATE email_fixture SET email='Updated-Synthetic@example.test';
 IF NOT EXISTS(SELECT FROM public.users u JOIN email_fixture f ON u.auth_user_id=f.id WHERE u.email='updated-synthetic@example.test')
 THEN RAISE EXCEPTION 'Synchronization failed'; END IF;
 BEGIN
  UPDATE email_fixture SET email='company@example.test';
  RAISE EXCEPTION 'Collision allowed';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 BEGIN
  UPDATE email_fixture SET email='unverified@example.test',email_confirmed_at=NULL;
  RAISE EXCEPTION 'Unconfirmed address allowed';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'Invalid confirmed address' THEN RAISE; END IF; END;
END $$;
ROLLBACK;
