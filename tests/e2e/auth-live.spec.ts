import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
test.use({ trace: "off", screenshot: "off", video: "off" });
test("linked Supabase profiles", async ({ request }) => {
  test.skip(process.env.RUN_AUTH_CHECK !== "1");
  const { createClient } = await import("@supabase/supabase-js");
  const { createSeed } = await import("../../app/lib/seed");
  const keys = JSON.parse(readFileSync(".env.supabase-test.json", "utf8"));
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  expect(url).toBe("https://ioeakvlajwsouwtdbcoh.supabase.co");
  expect((await request.post("/api/auth-check")).status()).toBe(401);
  for (const a of (await createSeed()).accounts) {
    const client = createClient(
      url,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const login = await client.auth.signInWithPassword({
      email: a.email,
      password: keys[a.email].password,
    });
    if (!a.active) {
      expect(login.error?.code).toBe("user_banned");
      continue;
    }
    expect(login.error?.code ?? login.error?.status).toBeUndefined();
    try {
      const result = await request.post("/api/auth-check", {
        headers: {
          Authorization: "Bearer " + login.data.session!.access_token,
        },
      });
      expect(result.status(), a.email).toBe(200);
      expect(await result.json()).toEqual({ role: a.role });
    } finally {
      await client.auth.signOut({ scope: "local" });
    }
  }
});
