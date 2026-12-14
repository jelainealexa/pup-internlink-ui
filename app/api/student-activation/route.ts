import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { passwordPolicy } from "../../lib/updates";
import { limitedJson } from "../../server/limitedJson";
const credentials = {
  studentNumber: z.string().trim().min(1).max(50),
  email: z.email().max(150).toLowerCase(),
  token: z.string().min(1).max(256),
};
const name = z.string().trim().min(1).max(80).optional();
const schema = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("account.verify-activation"),
    ...credentials,
  }),
  z.strictObject({
    type: z.literal("account.activate"),
    ...credentials,
    password: z.string().max(128),
    confirmPassword: z.string().max(128),
    firstName: name,
    lastName: name,
  }),
]);
export async function POST(request: Request) {
  const headers = { "Cache-Control": "private, no-store" };
  const deny = (status: number) => new Response(null, { status, headers });
  const body = await limitedJson(request);
  if (body instanceof Response) return body;
  const parsed = schema.safeParse(body);
  if (!parsed.success) return deny(422);
  const input = parsed.data;
  if (input.type === "account.activate") {
    try {
      passwordPolicy(input.password, input.confirmPassword);
    } catch {
      return deny(422);
    }
    if (input.password === input.token) return deny(422);
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (
    process.env.INTERNLINK_STUDENT_MODE !== "synthetic" ||
    url !== "https://ioeakvlajwsouwtdbcoh.supabase.co" ||
    !key?.startsWith("sb_secret_")
  )
    return deny(503);
  if (!input.email.endsWith("@example.test")) return deny(403);
  try {
    const admin = createClient(url, key, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
    });
    const { data: ticket, error } = await admin.rpc("il_student_ticket", {
      num: input.studentNumber,
      mail: input.email,
      proof: createHash("sha256").update(input.token).digest("hex"),
    });
    if (error) return deny(503);
    if (!z.uuid().safeParse(ticket).success) return deny(403);
    if (input.type === "account.verify-activation")
      return Response.json({ verified: true }, { headers });
    // Synthetic addresses cannot receive mail. The database trigger consumes the ticket on insert.
    const created = await admin.auth.admin.createUser({
      email: input.email,
      password: input.password,
      email_confirm: true,
      app_metadata: { il_ticket: ticket },
      user_metadata: { first_name: input.firstName, last_name: input.lastName },
    });
    if (created.error || !created.data.user)
      return deny(created.error?.status === 429 ? 429 : 503);
    const linked = await admin
      .from("users")
      .select("user_id")
      .eq("auth_user_id", created.data.user.id)
      .eq("user_role", "student")
      .eq("account_status", "active")
      .eq("must_change_password", false)
      .single();
    if (linked.error || !linked.data) return deny(503);
    return Response.json({ activated: true }, { headers });
  } catch {
    return deny(503);
  }
}
