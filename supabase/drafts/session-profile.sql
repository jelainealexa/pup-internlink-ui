-- Apply after workspace.sql. Verify the session as well as the signed-in identity.
BEGIN;
SET LOCAL lock_timeout='3s';
CREATE FUNCTION public.il_session_profile(subject_id uuid,session_id uuid)
RETURNS TABLE(user_id integer,user_role text,account_status text,must_change_password boolean,is_coordinator boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT u.user_id,u.user_role::text,u.account_status::text,u.must_change_password,
 CASE WHEN u.user_role='faculty' THEN f.is_coordinator ELSE false END
 FROM public.users u JOIN auth.sessions s ON s.user_id=u.auth_user_id
 LEFT JOIN public.faculties f ON u.user_role='faculty' AND f.user_id=u.user_id
 WHERE u.auth_user_id=$1 AND s.id=$2 AND (s.not_after IS NULL OR s.not_after>now())
 AND u.account_status='active' AND NOT u.must_change_password
$$;
REVOKE ALL ON FUNCTION public.il_session_profile(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.il_session_profile(uuid,uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.internlink_my_user_id()
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT p.user_id FROM public.il_session_profile(auth.uid(),nullif(auth.jwt()->>'session_id','')::uuid) p
$$;
DO $check$
BEGIN
 IF EXISTS(SELECT FROM public.il_session_profile(gen_random_uuid(),gen_random_uuid()))
 OR has_function_privilege('authenticated','public.il_session_profile(uuid,uuid)','execute')
 OR has_function_privilege('anon','public.il_session_profile(uuid,uuid)','execute')
 OR NOT has_function_privilege('service_role','public.il_session_profile(uuid,uuid)','execute')
 OR public.internlink_my_user_id() IS NOT NULL THEN RAISE EXCEPTION 'session validation failed';END IF;
END $check$;
NOTIFY pgrst,'reload schema';
COMMIT;
