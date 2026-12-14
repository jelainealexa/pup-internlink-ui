import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, afterAll, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
const db = new PGlite();
beforeAll(async () => {
  await db.exec(`
CREATE ROLE service_role BYPASSRLS; CREATE ROLE anon; CREATE ROLE authenticated;
CREATE TABLE users(user_id serial primary key, user_role text not null,email varchar(150) not null,first_name varchar(100),last_name varchar(100),account_status text not null,auth_user_id uuid,must_change_password boolean default false,updated_at timestamptz default now());
CREATE TABLE departments(department_code varchar(10) primary key);
CREATE TABLE faculties(faculty_no varchar(12) primary key,user_id int,user_role text,department_code varchar(10),is_coordinator boolean);
ALTER TABLE users ADD CONSTRAINT uq_users_id_role UNIQUE(user_id,user_role);
ALTER TABLE faculties ADD CONSTRAINT uq_faculty_user_id UNIQUE(user_id),
 ADD CONSTRAINT fk_faculty_users FOREIGN KEY(user_id,user_role) REFERENCES users(user_id,user_role),
 ADD CONSTRAINT fk_faculty_departments FOREIGN KEY(department_code) REFERENCES departments(department_code);
CREATE TABLE section_assignments(assignment_id serial primary key,faculty_no varchar(12),program_code text,year_level int,section text,assigned_by text,assigned_at timestamptz default now(),CONSTRAINT uq_section_one_adviser UNIQUE(program_code,year_level,section));
CREATE TABLE programs(program_code text primary key);INSERT INTO programs VALUES ('CS');CREATE TABLE students(student_no text primary key,program_code text,year_level int,section text);
CREATE VIEW v_students AS SELECT student_no,faculty_no AS adviser_id FROM students LEFT JOIN section_assignments USING(program_code,year_level,section);
CREATE TABLE applications(application_id int,student_no text);
CREATE TABLE internship_placements(application_id int,adviser_id varchar(12),placement_status text);
INSERT INTO departments VALUES('CS');
INSERT INTO users(user_role,email,first_name,last_name,account_status,auth_user_id) VALUES
 ('faculty','coord@example.test','Test','Coordinator','active',gen_random_uuid()),
 ('faculty','staff@example.test','Test','Staff','active',gen_random_uuid());
INSERT INTO faculties VALUES ('C1',1,'faculty','CS',true),('F1',2,'faculty','CS',false);
INSERT INTO students VALUES ('2023-01957-MN-0','CS',4,'A');
INSERT INTO applications VALUES(1,'2023-01957-MN-0');
INSERT INTO internship_placements VALUES(1,'F2','active');
`);
  for (const f of ["faculty-integrity", "faculty-write"])
    await db.exec(readFileSync("supabase/drafts/" + f + ".sql", "utf8"));
  await db.exec(
    "GRANT SELECT ON programs TO service_role; GRANT ALL ON users,faculties,students,applications,internship_placements,section_assignments,v_students TO service_role; GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO service_role; SET ROLE service_role",
  );
}, 30000);
afterAll(async () => {
  await db.close();
});
const draft = {
  type: "faculty.save",
  facultyNumber: "F3",
  firstName: "Example",
  lastName: "Adviser",
  departmentCode: "CS",
  email: "example@example.test",
  status: "pending",
};
const write = (p: object, id = randomUUID(), actor = 1) =>
  db.query("select il_faculty_write($1,$2,$3)", [actor, id, JSON.stringify(p)]);
it("restricts the RPC and rechecks coordinator privileges", async () => {
  expect(
    (
      await db.query(
        "select has_function_privilege('authenticated','il_faculty_write(int,uuid,jsonb)','execute') as allowed",
      )
    ).rows,
  ).toEqual([{ allowed: false }]);
  await expect(write(draft, randomUUID(), 2)).rejects.toMatchObject({
    code: "42501",
  });
});
it("rolls back the profile when the faculty insert fails", async () => {
  await expect(
    write({ ...draft, departmentCode: "BAD" }),
  ).rejects.toMatchObject({ code: "23503" });
  expect(
    (await db.query("select * from users where email='example@example.test'"))
      .rows,
  ).toHaveLength(0);
});
it("registers once, rejects receipt reuse and prevents stale edits", async () => {
  const key = randomUUID();
  await write(draft, key);
  await write(draft, key);
  await expect(
    write({ ...draft, lastName: "Other" }, key),
  ).rejects.toMatchObject({ code: "23505" });
  const rows = (
    await db.query<{ stamp: string; auth_user_id: null }>(
      "select updated_at::text stamp,auth_user_id from users where email='example@example.test' and account_status='pending' and must_change_password",
    )
  ).rows;
  expect(rows).toHaveLength(1);
  expect(rows[0].auth_user_id).toBeNull();
  const edit = {
    ...draft,
    id: "F3",
    oldDepartment: "CS",
    updatedAt: rows[0].stamp,
    firstName: "Changed",
  };
  await write(edit);
  await expect(write(edit)).rejects.toMatchObject({ code: "40001" });
  expect(
    (
      await db.query(
        "select first_name from users where email='example@example.test'",
      )
    ).rows,
  ).toEqual([{ first_name: "Changed" }]);
});
it("protects linked emails and coordinator profiles", async () => {
  const stamp = (
    await db.query<{ stamp: string }>(
      "select updated_at::text stamp from users where user_id=2",
    )
  ).rows[0].stamp;
  for (const id of ["F1", "C1"])
    await expect(
      write({
        ...draft,
        id,
        facultyNumber: id,
        updatedAt: stamp,
        oldDepartment: "CS",
        status: "active",
      }),
    ).rejects.toMatchObject({ code: "23514" });
});
it("rejects conflicting placements and stale sections, preserves history and records the coordinator", async () => {
  const { revision } = (
    await db.query<{ revision: string }>("select revision from il_sections()")
  ).rows[0];
  const cmd = {
    type: "faculty.assign-section",
    program: "CS",
    section: "A",
    year: 4,
    revision,
    facultyNumber: "F1",
  };
  await expect(write(cmd)).rejects.toMatchObject({ code: "IL001" });
  await db.exec(
    "update internship_placements set placement_status='completed'",
  );
  await write(cmd);
  await expect(write(cmd)).rejects.toMatchObject({ code: "40001" });
  expect(
    (await db.query("select faculty_no,assigned_by from section_assignments"))
      .rows,
  ).toEqual([{ faculty_no: "F1", assigned_by: "C1" }]);
  expect(
    (await db.query("select adviser_id from internship_placements")).rows,
  ).toEqual([{ adviser_id: "F2" }]);
});

it("assigns an empty section before student registration and prevents replacement by a stale create", async () => {
  const cmd = {
    type: "faculty.assign-section",
    program: "CS",
    section: "Z",
    year: 4,
    revision: "new",
    facultyNumber: "F1",
  };
  await expect(write({ ...cmd, program: "BAD" })).rejects.toMatchObject({
    code: "23514",
  });
  await write(cmd);
  expect(
    (
      await db.query(
        "select adviser,students from il_sections() where section='Z'",
      )
    ).rows,
  ).toEqual([{ adviser: "F1", students: 0 }]);
  await expect(write(cmd)).rejects.toMatchObject({ code: "40001" });
});
it("limits faculty_receipts and wrapper access to trusted roles", async () => {
  const functions = (
    await db.query(`SELECT p.proname AS name,
 has_function_privilege('anon',p.oid,'EXECUTE') AS anonymous,
 has_function_privilege('authenticated',p.oid,'EXECUTE') AS browser,
 has_function_privilege('service_role',p.oid,'EXECUTE') AS server,
 EXISTS (SELECT FROM unnest(p.proconfig) s WHERE s='search_path=pg_catalog') AS fixed_path
 FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname IN ('il_sections','il_faculty_write') ORDER BY 1`)
  ).rows;
  expect(functions).toEqual(
    ["il_faculty_write", "il_sections"].map((name) => ({
      name,
      anonymous: false,
      browser: false,
      server: true,
      fixed_path: true,
    })),
  );
  const access =
    await db.query(`SELECT role_name FROM (VALUES ('anon'),('authenticated')) r(role_name)
 WHERE has_schema_privilege(role_name::name,'il_private','USAGE') OR
 has_any_column_privilege(role_name::name,'il_private.faculty_receipts','SELECT,INSERT,UPDATE')
 OR has_table_privilege(role_name::name,'il_private.faculty_receipts','DELETE,TRUNCATE')`);
  expect(access.rows).toEqual([]);
});
