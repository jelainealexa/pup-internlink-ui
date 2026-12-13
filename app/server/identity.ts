import { createClient } from "@supabase/supabase-js";
import { mappedRole } from "../lib/authMapping";

export async function resolveRole(request: Request) {
  const token = request.headers
    .get("authorization")
    ?.match(/^Bearer ([\w.-]+)$/)?.[1];
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  const deny = (status: number) => new Response(null, { status });
  if (!token) return deny(401);
  if (
    !key?.startsWith("sb_secret_") ||
    url !== "https://ioeakvlajwsouwtdbcoh.supabase.co"
  )
    return deny(503);
  try {
    const admin = createClient(url, key, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
    });
    const { data, error } = await admin.auth.getUser(token);
    if (error)
      return deny([400, 401, 403, 422].includes(error.status ?? 0) ? 401 : 503);
    if (!data.user) return deny(401);
    const profile = await admin
      .from("users")
      .select("user_id,user_role,account_status,must_change_password")
      .eq("auth_user_id", data.user.id)
      .single();
    if (profile.error) return deny(profile.status === 406 ? 403 : 503);
    if (
      profile.data.must_change_password !== false ||
      profile.data.account_status !== "active"
    )
      return deny(403);
    const row = profile.data;
    let coordinator = false;
    if (row.user_role === "faculty") {
      const faculty = await admin
        .from("faculties")
        .select("is_coordinator")
        .eq("user_id", row.user_id)
        .single();
      if (faculty.error) return deny(faculty.status === 406 ? 403 : 503);
      if (typeof faculty.data.is_coordinator !== "boolean") return deny(403);
      coordinator = faculty.data.is_coordinator;
    }
    const role = mappedRole({ ...row, is_coordinator: coordinator });
    return role && Number.isSafeInteger(row.user_id)
      ? { role, admin, userId: row.user_id }
      : deny(403);
  } catch {
    return deny(503);
  }
}
export async function canDecide(
  actor: Exclude<Awaited<ReturnType<typeof resolveRole>>, Response>,
  applicationId: string,
) {
  if (
    actor.role !== "Company Supervisor" ||
    !/^[1-9]\d{0,9}$/.test(applicationId) ||
    Number(applicationId) > 2147483647
  )
    return false;
  const staff = await actor.admin
    .from("company_staff")
    .select("company_id")
    .eq("user_id", actor.userId)
    .eq("user_role", "company")
    .single();
  if (staff.error || !Number.isInteger(staff.data.company_id)) return false;
  const application = await actor.admin
    .from("applications")
    .select("application_id,internship_opportunities!inner(company_id)")
    .eq("application_id", Number(applicationId))
    .eq("internship_opportunities.company_id", staff.data.company_id)
    .maybeSingle();
  return (
    !application.error &&
    application.data?.application_id === Number(applicationId)
  );
}
