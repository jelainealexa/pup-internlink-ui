import { createClient } from "@supabase/supabase-js";
import { mappedRole } from "../lib/authMapping";

// Retry only the two identity reads on a transport failure. Never replay writes.
export const identityFetch: typeof fetch = async (input, init) => {
  const request = input instanceof Request ? input : null;
  const path = new URL(request?.url ?? String(input)).pathname;
  const method = init?.method ?? request?.method ?? "GET";
  try {
    return await fetch(input, init);
  } catch (error) {
    if (
      request ||
      init?.signal?.aborted ||
      !(error instanceof TypeError) ||
      !(
        (method === "GET" && path === "/auth/v1/user") ||
        (method === "POST" &&
          path === "/rest/v1/rpc/il_session_identity" &&
          typeof init?.body === "string")
      )
    )
      throw error;
    return fetch(input, init);
  }
};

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
      global: { fetch: identityFetch },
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
    // Read the session claim only after Auth verified this exact bearer token.
    const parts = token.split(".");
    if (parts.length !== 3) return deny(401);
    let sessionId: unknown;
    try {
      sessionId = JSON.parse(
        Buffer.from(parts[1], "base64url").toString("utf8"),
      ).session_id;
    } catch {
      return deny(401);
    }
    if (
      typeof sessionId !== "string" ||
      !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(sessionId)
    )
      return deny(401);
    const profile = await admin
      .rpc("il_session_identity", {
        subject_id: data.user.id,
        session_id: sessionId,
      })
      .single();
    if (profile.error) return deny(profile.status === 406 ? 403 : 503);
    const row = profile.data as {
      user_id: number;
      must_change_password: boolean;
      display_name?: string;
    } | null;
    if (!row || row.must_change_password !== false) return deny(403);
    const role = mappedRole(row);
    return role && Number.isSafeInteger(row.user_id)
      ? { role, admin, userId: row.user_id, displayName: row.display_name }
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
