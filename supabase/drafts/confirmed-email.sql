-- Run after student-registration.sql. Only committed Auth email changes reach profiles.
BEGIN;
SET LOCAL lock_timeout='3s';
CREATE OR REPLACE FUNCTION il_private.sync_confirmed_email()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE address text := lower(btrim(NEW.email));
BEGIN
 PERFORM 1 FROM public.users WHERE auth_user_id=NEW.id FOR UPDATE;
 IF NOT FOUND THEN RETURN NEW; END IF;
 IF NEW.email_confirmed_at IS NULL OR address IS NULL OR length(address) NOT BETWEEN 3 AND 150
    OR address !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' THEN
  RAISE EXCEPTION 'Invalid confirmed address';
 END IF;
 IF EXISTS (SELECT FROM public.users WHERE lower(btrim(email))=address AND auth_user_id IS DISTINCT FROM NEW.id)
 THEN RAISE EXCEPTION 'Address unavailable' USING ERRCODE='23505'; END IF;
 UPDATE public.users SET email=address WHERE auth_user_id=NEW.id;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION il_private.sync_confirmed_email() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS il_confirmed_email ON auth.users;
CREATE TRIGGER il_confirmed_email AFTER UPDATE OF email ON auth.users
 FOR EACH ROW WHEN (OLD.email IS DISTINCT FROM NEW.email)
 EXECUTE FUNCTION il_private.sync_confirmed_email();
COMMIT;
