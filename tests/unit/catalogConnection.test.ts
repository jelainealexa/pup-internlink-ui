import { it, expect, vi } from "vitest";
import { auditOptions, readCatalog } from "../../scripts/supabase-catalog.mjs";
const uri =
  "postgresql://postgres.ioeakvlajwsouwtdbcoh:[test%40only]@aws-1-ap-southeast-1.pooler.supabase.com:5432/postgres";
it("pins verified TLS and only removes template delimiters on request", () => {
  expect(
    auditOptions({ SUPABASE_DB_URL: uri + "?sslmode=disable" }),
  ).toMatchObject({
    ssl: { rejectUnauthorized: true },
    port: 5432,
    password: "[test@only]",
  });
  expect(auditOptions({ SUPABASE_DB_URL: uri }, true).password).toBe(
    "test@only",
  );
  for (const target of [
    "",
    uri.replace("ioeakvlajwsouwtdbcoh", "other"),
    uri.replace("5432", "6543"),
    uri.replace("supabase.com", "supabase.com.example.org"),
  ])
    expect(() => auditOptions({ SUPABASE_DB_URL: target })).toThrow();
});
it("rolls back even on an incomplete export", async () => {
  const query = vi.fn().mockResolvedValue({ rows: [] });
  await expect(readCatalog({ query })).rejects.toThrow();
  expect(query.mock.calls[0][0]).toBe("BEGIN READ ONLY");
  expect(query.mock.calls.at(-1)?.[0]).toBe("ROLLBACK");
});
