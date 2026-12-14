import { createServer } from "vite";
import { createClient } from "@supabase/supabase-js";
const url = "https://ioeakvlajwsouwtdbcoh.supabase.co";
const key = process.env.SUPABASE_SECRET_KEY;
const pub = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (
  process.env.NEXT_PUBLIC_SUPABASE_URL !== url ||
  !key?.startsWith("sb_secret_") ||
  !pub?.startsWith("sb_publishable_")
)
  throw Error("Check local project configuration");
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  appType: "custom",
});
const { createSeed } = await vite.ssrLoadModule("/app/lib/seed.ts");
const { identityFor } = await vite.ssrLoadModule("/app/lib/authMapping.ts");
const { accounts } = await createSeed();
await vite.close();
const options = {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
};
const client = createClient(url, key, options);
const { data, error } = await client.auth.admin.listUsers({
  perPage: 1000,
  page: 1,
});
if (error || data.users.length >= 1000)
  throw Error("Cannot preflight Auth inventory");
const known = new Map(data.users.map((u) => [u.email, u]));
const { data: rows, error: failure } = await client
  .from("users")
  .select(
    "email,auth_user_id,user_role,account_status,must_change_password,faculties(is_coordinator)",
  )
  .in(
    "email",
    accounts.map((a) => a.email),
  );
if (failure) throw Error("Profile check failed " + failure.code);
for (const a of accounts) {
  const id = identityFor(a);
  const user = known.get(a.email);
  const matches = rows.filter((r) => r.email === a.email);
  const row = matches[0];
  const faculty = Array.isArray(row?.faculties)
    ? row.faculties[0]
    : row?.faculties;
  const status = !user
    ? "missing Auth"
    : !row
      ? "missing profile"
      : matches.length !== 1 ||
          row.auth_user_id !== user.id ||
          row.user_role !== id.user_role ||
          row.account_status !== id.account_status ||
          (id.user_role === "faculty" &&
            faculty?.is_coordinator !== id.is_coordinator)
        ? "mismatch"
        : row.must_change_password
          ? "password change required"
          : "matched";
  console.log(a.email, a.role, status);
  if (status !== "matched") process.exitCode = 1;
}
