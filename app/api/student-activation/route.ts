import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { passwordPolicy } from "../../lib/updates";

const credentials = {
  studentNumber: z.string().trim().min(1).max(50),
  email: z.email().max(150).toLowerCase(),
  token: z.string().min(1).max(256),
};
const name = z.string().trim().min(1).max(80).optional();
export async function POST(request: Request) {
  const deny = (status: number) =>
    new Response(null, { status, headers: { "Cache-Control": "no-store" } });
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
    return deny(415);
  if (request.headers.get("sec-fetch-site") === "cross-site") return deny(403);
  if (Number(request.headers.get("content-length")) > 8192) return deny(413);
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
  const body = await request.json().catch(() => null);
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
    // No hosted mutation until password and profile activation can commit together.
    return deny(503);
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  const pub = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (
    url !== "https://ioeakvlajwsouwtdbcoh.supabase.co" ||
    !key?.startsWith("sb_secret_") ||
    !pub?.startsWith("sb_publishable_")
  )
    return deny(503);
  const opts = {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  };
  const auth = createClient(url, pub, opts).auth;
  try {
    const { data, error } = await auth.signInWithPassword({
      email: input.email,
      password: input.token,
    });
    if (error || !data.user) return deny(error?.status === 429 ? 429 : 403);
    try {
      const admin = createClient(url, key, opts);
      const profile = await admin
        .from("users")
        .select("user_id,email")
        .eq("auth_user_id", data.user.id)
        .eq("user_role", "student")
        .eq("account_status", "pending")
        .eq("must_change_password", true)
        .single();
      if (profile.error || profile.data.email.toLowerCase() !== input.email)
        return deny(403);
      const student = await admin
        .from("students")
        .select("student_no")
        .eq("user_id", profile.data.user_id)
        .single();
      if (
        student.error ||
        student.data.student_no.toLowerCase() !==
          input.studentNumber.toLowerCase()
      )
        return deny(403);
      return Response.json(
        { verified: true },
        { headers: { "Cache-Control": "no-store" } },
      );
    } finally {
      await auth.signOut({ scope: "local" });
    }
  } catch {
    return deny(503);
  }
}
