import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { facultyDirectory, sectionList } from "../../app/lib/facultyDirectory";

// Opt-in. No domain writes or saved traces containing live access tokens.
test.use({ trace: "off", screenshot: "off", video: "off" });
test("connected coordinator directories and section access", async ({
  request,
  baseURL,
}) => {
  test.skip(process.env.RUN_COORDINATOR_CHECK !== "1");
  const origin = new URL(baseURL!);
  expect(origin.origin).toMatch(/^http:\/\/(127\.0\.0\.1|localhost):\d+$/);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  expect(url).toBe("https://ioeakvlajwsouwtdbcoh.supabase.co");
  const accounts = JSON.parse(readFileSync(".env.supabase-test.json", "utf8"));
  const sections = "/api/coordinator/faculty-write";
  expect((await request.get(sections)).status()).toBe(401);
  for (const email of ["coordinator@example.test", "student@example.test"]) {
    const auth = createClient(
      url,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      {
        auth: { persistSession: false, autoRefreshToken: false },
      },
    ).auth;
    const { data, error } = await auth.signInWithPassword({
      email,
      password: accounts[email].password,
    });
    expect(error?.code ?? error?.status).toBeUndefined();
    try {
      const get = (path: string) =>
        request.get(path, {
          maxRedirects: 0,
          headers: { Authorization: "Bearer " + data.session!.access_token },
        });
      const response = await get(sections);
      if (email === "student@example.test") {
        expect(response.status()).toBe(403);
        continue;
      }
      expect(response.status()).toBe(200);
      expect(sectionList.safeParse(await response.json()).success).toBe(true);
      const faculty = await get("/api/coordinator/faculty");
      expect(faculty.status()).toBe(200);
      expect(faculty.headers()["x-faculty-writes"]).toBe("enabled");
      expect(facultyDirectory.safeParse(await faculty.json()).success).toBe(
        true,
      );
      for (const path of [
        "/api/coordinator/departments",
        "/api/coordinator/requirements",
        "/api/students",
        "/api/partners",
      ]) {
        expect((await get(path)).status(), path).toBe(200);
      }
    } finally {
      const logout = await auth.signOut({ scope: "local" });
      expect(logout.error?.status).toBeUndefined();
    }
  }
});
