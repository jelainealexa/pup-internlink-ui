import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
const db = new PGlite();
const draft = {
  studentNumber: "2023-01957-MN-0",
  email: "test@example.test",
  firstName: "Test",
  lastName: "Student",
  yearLevel: 4,
  section: "A",
  program: "CS",
  contactNo: "09123456789",
};
const proof = "a".repeat(64);
const write = (input: object, id = randomUUID(), actor = 1) =>
  db.query("select il_register_student($1,$2,$3,$4)", [
    actor,
    id,
    JSON.stringify(input),
    proof,
  ]);
const execDraft = (name: string) =>
  db.exec(readFileSync("supabase/drafts/" + name + ".sql", "utf8"));
beforeAll(async () => {
  await db.exec(`
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE TABLE auth.users(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),email text UNIQUE,raw_app_meta_data jsonb,raw_user_meta_data jsonb);
CREATE TABLE users(user_id serial primary key,user_role text,email text,first_name text,last_name text,auth_user_id uuid,account_status text,must_change_password bool,updated_at timestamptz);
CREATE TABLE programs(program_code text primary key);
CREATE TABLE faculties(user_id int,faculty_no text,is_coordinator bool,user_role text);
CREATE TABLE students(student_no varchar(12) primary key,user_id int,user_role text,program_code text,year_level int,section text,contact_no varchar(11),pre_registered_by text,pre_registered_at timestamptz);
CREATE TABLE applications(student_no varchar(12) references students(student_no));
CREATE TABLE student_submissions(student_no varchar(12) references students(student_no));
CREATE TABLE section_assignments(program_code text,year_level int,section text,faculty_no text,assigned_by text,unique(program_code,year_level,section));
INSERT INTO programs VALUES('CS');
INSERT INTO users(user_role,auth_user_id,account_status,must_change_password) VALUES('faculty',gen_random_uuid(),'active',false),('faculty',gen_random_uuid(),'active',false);
INSERT INTO faculties VALUES(1,'F1',false,'faculty'),(2,'C1',true,'faculty');
INSERT INTO section_assignments VALUES('CS',4,'A','F1','C1'),('CS',4,'B','F2','C1');
`);
  await db.exec(
    "CREATE VIEW v_students AS SELECT s.student_no,a.faculty_no AS adviser_id,u.email,u.account_status FROM students s JOIN users u USING(user_id) LEFT JOIN section_assignments a USING(program_code,year_level,section)",
  );
  await db.exec(`
    ALTER TABLE students ADD CONSTRAINT chk_students_no CHECK(student_no ~ '^[0-9]{12}$');
    ALTER VIEW v_students SET (security_invoker=true);
    CREATE TABLE internship_placements(id int);
    CREATE TABLE progress_reports(id int);
    CREATE TABLE evaluations(id int);
    CREATE VIEW v_student_placement_status WITH(security_invoker=true) AS SELECT student_no FROM applications;
    CREATE VIEW v_student_visible_evaluations WITH(security_invoker=true) AS SELECT student_no FROM applications;
    GRANT ALL ON v_students,v_student_placement_status,v_student_visible_evaluations TO service_role;
    CREATE POLICY internlink_read ON students FOR SELECT TO authenticated USING(student_no=current_setting('test.number'));
    CREATE POLICY internlink_read ON student_submissions FOR SELECT TO authenticated USING(student_no=current_setting('test.number'));
    CREATE POLICY internlink_read ON internship_placements FOR SELECT TO authenticated USING(EXISTS(SELECT student_no FROM applications WHERE student_no=current_setting('test.number')));
    CREATE POLICY internlink_read ON progress_reports FOR SELECT TO authenticated USING(EXISTS(SELECT student_no FROM applications WHERE student_no=current_setting('test.number')));
    CREATE POLICY internlink_read ON evaluations FOR SELECT TO authenticated USING(EXISTS(SELECT student_no FROM applications WHERE student_no=current_setting('test.number')));
    ALTER TABLE applications ENABLE ROW LEVEL SECURITY;
    CREATE POLICY internlink_read ON applications FOR SELECT TO authenticated USING(student_no=current_setting('test.number'));
    CREATE FUNCTION internlink_check_requirements() RETURNS trigger LANGUAGE plpgsql AS $$
      DECLARE v_student varchar(12);
      BEGIN v_student:=new.student_no; RETURN new; END $$;
    CREATE FUNCTION internlink_check_placement() RETURNS trigger LANGUAGE plpgsql AS $$
      DECLARE v_student varchar(12);
      BEGIN v_student:=new.student_no; RETURN new; END $$;
    CREATE TRIGGER check_app BEFORE INSERT ON applications FOR EACH ROW EXECUTE FUNCTION internlink_check_placement();
    CREATE TRIGGER check_sub BEFORE INSERT ON student_submissions FOR EACH ROW EXECUTE FUNCTION internlink_check_requirements();
    INSERT INTO students(student_no) VALUES('202300000001');
    INSERT INTO applications VALUES('202300000001');
    GRANT SELECT ON v_students TO anon;
  `);
  await expect(execDraft("student-number")).rejects.toThrow(
    /View grants changed/,
  );
  await db.exec("ROLLBACK");
  expect(
    (await db.query("select student_no from v_student_placement_status")).rows,
  ).toEqual([{ student_no: "202300000001" }]);
  await db.exec("REVOKE SELECT ON v_students FROM anon");
  await execDraft("student-number");
  await execDraft("student-number");
  await db.exec(`
    INSERT INTO students(student_no) VALUES('2023-01957-MN-0');
    INSERT INTO applications VALUES('2023-01957-MN-0');
    INSERT INTO student_submissions VALUES('2023-01957-MN-0');
    GRANT SELECT ON applications TO authenticated;
    SET test.number='202300000001';
    SET ROLE authenticated;
  `);
  expect((await db.query("select student_no from applications")).rows).toEqual([
    { student_no: "202300000001" },
  ]);
  await db.exec("RESET ROLE");
  await expect(
    db.exec("INSERT INTO students(student_no) VALUES('2023-01957-mn-0')"),
  ).rejects.toMatchObject({ code: "23514" });
  await db.exec(
    "DELETE FROM applications; DELETE FROM student_submissions; DELETE FROM students",
  );
  // Test double of the published RPC, including both inserts.
  await db.exec(`CREATE FUNCTION register_student(p_first_name text,p_last_name text,p_email text,p_student_no text,p_program_code text,p_year_level int,p_section text,p_registered_by text,p_contact_no text DEFAULT NULL,p_auth_user_id uuid DEFAULT NULL) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE uid int;
BEGIN
INSERT INTO public.users(first_name,last_name,email,user_role,account_status,must_change_password) VALUES(p_first_name,p_last_name,p_email,'student','pending',true) RETURNING user_id INTO uid;
INSERT INTO public.students(student_no,user_id,user_role,program_code,year_level,section,contact_no,pre_registered_by,pre_registered_at) VALUES(p_student_no,uid,'student',p_program_code,p_year_level,p_section,p_contact_no,p_registered_by,now());
RETURN CASE WHEN current_setting('test.bad_registration_id',true)='on' THEN -1 ELSE uid END;
END $$`);
  await execDraft("student-registration");
  await execDraft("student-activation-metadata");
}, 60000);
it("rolls back both inserts if registration returns the wrong user ID", async () => {
  await db.exec("SET test.bad_registration_id='on'");
  try {
    await expect(write(draft)).rejects.toMatchObject({ code: "23514" });
  } finally {
    await db.exec("SET test.bad_registration_id='off'");
  }
  expect((await db.query("select * from students")).rows).toHaveLength(0);
  expect(
    (await db.query("select * from users where user_role='student'")).rows,
  ).toHaveLength(0);
});
afterAll(async () => {
  await db.close();
});
it("widens all three identifiers without dropping references", async () => {
  expect(
    (
      await db.query(
        "select character_maximum_length n from information_schema.columns where table_schema='public' and column_name='student_no' and table_name in ('students','applications','student_submissions','v_students','v_student_placement_status','v_student_visible_evaluations')",
      )
    ).rows,
  ).toEqual(Array(6).fill({ n: 15 }));
  await expect(
    db.exec("insert into applications values('unknown')"),
  ).rejects.toMatchObject({ code: "23503" });
});
it("denies direct browser registration, coordinators and cross-section writes", async () => {
  expect(
    (
      await db.query(
        "select has_function_privilege('authenticated','il_register_student(int,uuid,jsonb,text)','execute') allowed",
      )
    ).rows,
  ).toEqual([{ allowed: false }]);
  await expect(write(draft, randomUUID(), 2)).rejects.toMatchObject({
    code: "42501",
  });
  await expect(write({ ...draft, section: "B" })).rejects.toMatchObject({
    code: "42501",
  });
});
it("rejects bad mobile numbers and cannot claim unassigned sections", async () => {
  await expect(write({ ...draft, contactNo: "123" })).rejects.toMatchObject({
    code: "23514",
  });
  expect(
    (await db.query("select * from users where user_role='student'")).rows,
  ).toHaveLength(0);
  await expect(write({ ...draft, section: "C" })).rejects.toMatchObject({
    code: "42501",
  });
  expect(
    (await db.query("select * from section_assignments where section='C'"))
      .rows,
  ).toHaveLength(0);
});
it("registers once and consumes credentials only with a matching Auth insert", async () => {
  const key = randomUUID();
  await write(draft, key);
  await write(draft, key);
  await expect(
    write({ ...draft, firstName: "Other" }, key),
  ).rejects.toMatchObject({ code: "23505" });
  expect((await db.query("select * from v_students")).rows).toEqual([
    {
      student_no: draft.studentNumber,
      email: draft.email,
      adviser_id: "F1",
      account_status: "pending",
    },
  ]);
  expect((await db.query("select contact_no from students")).rows).toEqual([
    { contact_no: draft.contactNo },
  ]);
  const ticket = async (p: string) =>
    (
      await db.query<{ t: string | null }>(
        "select il_student_ticket($1,$2,$3) t",
        [draft.studentNumber, draft.email, p],
      )
    ).rows[0].t;
  expect(await ticket("invalid")).toBeNull();
  const t = await ticket(proof);
  expect(t).toBeTruthy();
  const activate = (email: string) =>
    db.query(
      "insert into auth.users(email,raw_app_meta_data,raw_user_meta_data) values ($1,$2,$3)",
      [
        email,
        JSON.stringify({ il_ticket: t }),
        JSON.stringify({ first_name: "Corrected" }),
      ],
    );
  await expect(activate("wrong@example.test")).rejects.toMatchObject({
    code: "23514",
  });
  expect(await ticket(proof)).toBe(t);
  await activate(draft.email);
  expect(await ticket(proof)).toBeNull();
  await expect(write(draft, key)).rejects.toMatchObject({ code: "23505" });
  expect(
    (
      await db.query(
        "select first_name,account_status,must_change_password from users u join auth.users a on a.id=u.auth_user_id",
      )
    ).rows,
  ).toEqual([
    {
      first_name: "Corrected",
      account_status: "active",
      must_change_password: false,
    },
  ]);
});
it("activates once when Auth adds the ticket after inserting the user", async () => {
  const email = "delayed@example.test";
  const studentNumber = "2023-01958-MN-0";
  await write({ ...draft, email, studentNumber });
  const ticket = async () =>
    (
      await db.query<{ value: string | null }>(
        "select il_student_ticket($1,$2,$3) as value",
        [studentNumber, email, proof],
      )
    ).rows[0].value;
  const value = await ticket();
  expect(value).toBeTruthy();
  const meta = JSON.stringify({ il_ticket: value });
  await db.query(
    "insert into auth.users(email,raw_user_meta_data) values($1,$2)",
    [email, JSON.stringify({ first_name: "Updated", il_ticket: value })],
  );
  const update = (mail: string) =>
    db.query("update auth.users set raw_app_meta_data=$1 where email=$2", [
      meta,
      mail,
    ]);
  await db.exec(
    "insert into auth.users(email,raw_app_meta_data) values('other@example.test','{}')",
  );
  await expect(update("other@example.test")).rejects.toMatchObject({
    code: "23514",
  });
  expect(await ticket()).toBe(value);
  await update(email);
  expect(await ticket()).toBeNull();
  await db.query(
    "update auth.users set raw_app_meta_data=raw_app_meta_data || '{\"other\":true}' where email=$1",
    [email],
  );
  expect(
    (
      await db.query(
        "select u.first_name,u.account_status,u.must_change_password from public.users u join auth.users a on u.auth_user_id=a.id where a.email=$1",
        [email],
      )
    ).rows,
  ).toEqual([
    {
      first_name: "Updated",
      account_status: "active",
      must_change_password: false,
    },
  ]);
  await db.query(
    "update auth.users set raw_app_meta_data='{}' where email=$1",
    [email],
  );
  await expect(update(email)).rejects.toMatchObject({ code: "23514" });
});
it("leaves unrelated signups alone", async () => {
  await db.exec(
    "insert into auth.users(email) values('unrelated@example.test')",
  );
  expect(
    (await db.query("select * from users where email='unrelated@example.test'"))
      .rows,
  ).toEqual([]);
});
it("limits registrations and wrapper access to trusted roles", async () => {
  const functions = (
    await db.query(`SELECT p.proname AS name,
 has_function_privilege('anon',p.oid,'EXECUTE') AS anonymous,
 has_function_privilege('authenticated',p.oid,'EXECUTE') AS browser,
 has_function_privilege('service_role',p.oid,'EXECUTE') AS server,
 EXISTS (SELECT FROM unnest(p.proconfig) s WHERE s='search_path=pg_catalog') AS fixed_path
 FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname IN ('il_register_student','il_student_ticket') ORDER BY 1`)
  ).rows;
  expect(functions).toEqual(
    ["il_register_student", "il_student_ticket"].map((name) => ({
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
 has_any_column_privilege(role_name::name,'il_private.registrations','SELECT,INSERT,UPDATE')
 OR has_table_privilege(role_name::name,'il_private.registrations','DELETE,TRUNCATE')`);
  expect(access.rows).toEqual([]);
});
