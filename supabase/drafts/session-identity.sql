-- Extend the existing session check with the signed-in user's display name only.
BEGIN;
CREATE OR REPLACE FUNCTION public.il_session_identity(subject_id uuid,session_id uuid)
RETURNS TABLE(user_id integer,user_role text,account_status text,must_change_password boolean,is_coordinator boolean,display_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT p.*,nullif(btrim(concat_ws(' ',u.first_name,u.last_name)),'')
 FROM public.il_session_profile($1,$2) p JOIN public.users u ON u.user_id=p.user_id AND u.auth_user_id=$1
$$;
REVOKE ALL ON FUNCTION public.il_session_identity(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.il_session_identity(uuid,uuid) TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
