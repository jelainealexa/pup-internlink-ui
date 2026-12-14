import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { it, expect } from "vitest";
it("collects catalog-only RLS, column privileges, RPC grants, triggers and student number dependencies", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
CREATE TABLE students(student_no varchar(12) PRIMARY KEY, email text);
INSERT INTO students VALUES ('T1','row@example.test');
CREATE VIEW v_students WITH(security_invoker=true) AS SELECT student_no FROM students;
ALTER TABLE students ENABLE ROW LEVEL SECURITY;
CREATE POLICY limited ON students FOR SELECT TO authenticated USING (email='policy@example.test');
GRANT SELECT(student_no) ON students TO authenticated;
GRANT UPDATE(email) ON students TO anon;
CREATE FUNCTION register_student() RETURNS void LANGUAGE sql AS $$ SELECT NULL::void $$;
REVOKE EXECUTE ON FUNCTION register_student() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION register_student() TO service_role;
CREATE FUNCTION example_trigger() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;
CREATE TRIGGER example BEFORE INSERT ON students FOR EACH ROW EXECUTE FUNCTION example_trigger();
ALTER TABLE students DISABLE TRIGGER example;
BEGIN READ ONLY;
`);
    const { rows } = await db.query<{
      catalog_review: {
        objects: unknown[];
        policies: unknown[];
        routines: unknown[];
        triggers: unknown[];
        student_numbers: unknown[];
      };
    }>(readFileSync("supabase/review/catalog-export.sql", "utf8"));
    expect(rows).toHaveLength(1);
    const audit = rows[0].catalog_review;
    expect(audit.objects).toHaveLength(24);
    expect(audit.objects).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "users", actual_kind: null }),
        expect.objectContaining({ name: "v_students", invoker: true }),
        expect.objectContaining({
          name: "students",
          rls: true,
          grants: expect.objectContaining({
            anon: { read: false, write: true },
            authenticated: { read: true, write: false },
          }),
        }),
      ]),
    );
    expect(audit.policies).toMatchObject([
      { policyname: "limited", cmd: "SELECT" },
    ]);
    expect(audit.triggers).toMatchObject([{ enabled: "D", on_insert: true }]);
    expect(audit.routines).toMatchObject([
      {
        anon_execute: false,
        authenticated_execute: false,
        service_execute: true,
      },
    ]);
    expect(audit.student_numbers).toMatchObject([
      { column_type: "character varying(12)", dependent_views: ["v_students"] },
    ]);
    expect(JSON.stringify(audit)).not.toContain("@example.test");
    await db.exec("ROLLBACK");
  } finally {
    await db.close();
  }
}, 60000);
