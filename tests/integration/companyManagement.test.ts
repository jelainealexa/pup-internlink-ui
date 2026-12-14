import { PGlite } from "@electric-sql/pglite";
import { beforeAll, afterAll, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
const db = new PGlite();
beforeAll(async () => {
  await db.exec(`
CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role;
CREATE SCHEMA auth;CREATE TABLE auth.users(email text);
CREATE TYPE user_role AS ENUM ('faculty','company','supervisor','student');
CREATE TYPE work_mode AS ENUM ('onsite','remote','hybrid');
CREATE TABLE programs(program_code text PRIMARY KEY);
INSERT INTO programs VALUES('CS'),('IT');
CREATE TABLE opportunity_programs(opportunity_id int,program_code text,PRIMARY KEY(opportunity_id,program_code));
CREATE TABLE users(user_id serial primary key,user_role user_role,account_status text,auth_user_id uuid,must_change_password bool,first_name text,last_name text,email text);
CREATE TABLE faculties(user_id int,faculty_no text,user_role user_role,is_coordinator bool);
CREATE TABLE companies(company_id serial primary key,company_name text,address text,contact_email text,contact_no text,moa_start date,moa_end date,is_active bool);
CREATE TABLE company_staff(staff_id serial primary key,user_id int,company_id int,user_role user_role,company_position text,company_department text,contact_no text);
CREATE TABLE internship_opportunities(opportunity_id serial primary key,company_id int,supervisor_id int,title text,opp_description text,slots int,required_hours int,location text,work_mode work_mode,application_deadline date,opp_status text,updated_at timestamptz,qualifications text,skills text,responsibilities text,reviewed_by text,review_remarks text);
-- Stand-in for the deployed create_opportunity signature.
CREATE FUNCTION internlink_today() RETURNS date LANGUAGE sql AS $$ SELECT (now() AT TIME ZONE 'Asia/Manila')::date $$;
CREATE FUNCTION create_opportunity(p_company_id int,p_supervisor_id int,p_title text,p_slots int,p_program_codes text[] DEFAULT '{}',p_description text DEFAULT NULL,p_qualifications text DEFAULT NULL,p_skills text DEFAULT NULL,p_responsibilities text DEFAULT NULL,p_required_hours int DEFAULT NULL,p_location text DEFAULT NULL,p_work_mode work_mode DEFAULT 'onsite',p_deadline date DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql AS $$
DECLARE oid int;
BEGIN
 INSERT INTO public.internship_opportunities(company_id,supervisor_id,title,slots,application_deadline,updated_at,opp_status)
 VALUES(p_company_id,p_supervisor_id,p_title,p_slots,p_deadline,clock_timestamp(),'pending_company') RETURNING opportunity_id INTO oid;
 INSERT INTO public.opportunity_programs SELECT DISTINCT oid,code FROM unnest(p_program_codes) AS code;
 RETURN CASE WHEN current_setting('test.bad_posting_id',true)='on' THEN -1 ELSE oid END;
END $$;
INSERT INTO users(user_role,account_status,auth_user_id,must_change_password) SELECT r::user_role,'active',gen_random_uuid(),false FROM unnest(array['faculty','company','supervisor','supervisor','supervisor']) r;
INSERT INTO faculties VALUES(1,'C1','faculty',true);
INSERT INTO companies(company_name,moa_start,moa_end,is_active) VALUES('Test','2020-01-01','2099-12-31',true),('Other','2020-01-01','2099-12-31',true);
INSERT INTO company_staff(user_id,company_id,user_role) VALUES(2,1,'company'),(3,1,'supervisor'),(4,2,'supervisor'),(5,1,'supervisor');
`);
  await db.exec(readFileSync("supabase/drafts/company-management.sql", "utf8"));
}, 60000);
afterAll(async () => {
  await db.close();
});
const write = (actor: number, cmd: object, id = randomUUID()) =>
  db.query("select il_partner_write($1,$2,$3)", [
    actor,
    id,
    JSON.stringify(cmd),
  ]);
const create = {
  type: "company.create",
  name: "New",
  email: "co@example.test",
  moaStart: "2026-01-01",
  moaEnd: "2027-01-01",
  active: false,
};
it("checks agreement dates, duplicate names and actor-bound retries", async () => {
  const key = randomUUID();
  await expect(write(2, create)).rejects.toMatchObject({ code: "42501" });
  await expect(
    write(1, { ...create, moaEnd: "2020-01-01" }),
  ).rejects.toMatchObject({ code: "23514" });
  await write(1, create, key);
  await write(1, create, key);
  await expect(
    write(1, { ...create, name: "Another" }, key),
  ).rejects.toMatchObject({ code: "23505" });
  await expect(
    write(1, { ...create, name: " NEW ", email: "other@example.test" }),
  ).rejects.toMatchObject({ code: "23505" });
});
it("limits pending supervisor registration to permitted companies and roles", async () => {
  const staff = {
    type: "staff.create",
    companyId: 1,
    firstName: "Test",
    lastName: "Intern",
    email: "staff@example.test",
    role: "supervisor",
    position: "Lead",
    department: "Tech",
  };
  for (const actor of [2, 3])
    await expect(
      write(actor, { ...staff, role: "company" }),
    ).rejects.toMatchObject({ code: "42501" });
  await expect(write(2, { ...staff, companyId: 2 })).rejects.toMatchObject({
    code: "42501",
  });
  await write(2, staff);
  expect(
    (
      await db.query(
        "select account_status,must_change_password from users where email='staff@example.test'",
      )
    ).rows,
  ).toEqual([{ account_status: "pending", must_change_password: true }]);
});
it("requires two current approvals, active assignments, current agreement and a fresh revision", async () => {
  const input = {
    type: "posting.create",
    companyId: 1,
    supervisorId: 2,
    programCodes: ["IT", "CS"],
    title: "Test",
    description: "Test",
    slots: 2,
    hours: 200,
    location: "Manila",
    mode: "onsite",
    deadline: "2099-01-01",
  };
  await expect(write(1, input)).rejects.toMatchObject({ code: "42501" });
  for (const programCodes of [[], ["IT", "IT"], ["UNKNOWN"]])
    await expect(write(2, { ...input, programCodes })).rejects.toMatchObject({
      code: "23514",
    });
  await write(2, input);
  expect(
    (await db.query("select program_code from opportunity_programs order by 1"))
      .rows,
  ).toEqual([{ program_code: "CS" }, { program_code: "IT" }]);
  await db.exec("SET test.bad_posting_id='on'");
  try {
    await expect(write(2, input)).rejects.toMatchObject({ code: "23514" });
  } finally {
    await db.exec("SET test.bad_posting_id='off'");
  }
  expect(
    (await db.query("select opportunity_id from internship_opportunities"))
      .rows,
  ).toHaveLength(1);
  expect(
    (await db.query("select * from opportunity_programs")).rows,
  ).toHaveLength(2);
  const version = async () =>
    (
      await db.query<{ v: string }>(
        "select updated_at::text v from internship_opportunities",
      )
    ).rows[0].v;
  const post = async (actor: number, action: string, supervisorId?: number) =>
    write(actor, {
      type: "posting." + action,
      companyId: 1,
      postingId: 1,
      version: await version(),
      supervisorId,
    });
  const old = await version();
  await expect(post(1, "approve")).rejects.toMatchObject({ code: "42501" });
  await post(2, "approve");
  await expect(
    write(1, {
      type: "posting.approve",
      companyId: 1,
      postingId: 1,
      version: old,
    }),
  ).rejects.toMatchObject({ code: "40001" });
  await expect(post(2, "activate")).rejects.toMatchObject({ code: "23514" });
  await post(1, "approve");
  for (const id of [1, 3, 5])
    await expect(post(2, "assign", id)).rejects.toMatchObject({
      code: "23514",
    });
  await post(2, "assign", 4);
  await db.exec("update companies set is_active=false where company_id=1");
  await expect(post(2, "activate")).rejects.toMatchObject({ code: "23514" });
  await db.exec(
    "update companies set is_active=true,moa_end='2020-01-02' where company_id=1",
  );
  await expect(post(2, "activate")).rejects.toMatchObject({ code: "23514" });
  await db.exec("update companies set moa_end='2099-01-01' where company_id=1");
  await post(2, "activate");
  await expect(post(2, "assign")).rejects.toMatchObject({ code: "23514" });
  await post(1, "deactivate");
  await db.exec("update internship_opportunities set title='Changed'");
  expect(
    (
      await db.query(
        "select opp_status,reviewed_by,supervisor_id from internship_opportunities",
      )
    ).rows,
  ).toEqual([
    { opp_status: "pending_company", reviewed_by: null, supervisor_id: 4 },
  ]);
});
it("limits partner_events and wrapper access to trusted roles", async () => {
  const functions = (
    await db.query(`SELECT p.proname AS name,
 has_function_privilege('anon',p.oid,'EXECUTE') AS anonymous,
 has_function_privilege('authenticated',p.oid,'EXECUTE') AS browser,
 has_function_privilege('service_role',p.oid,'EXECUTE') AS server,
 EXISTS (SELECT FROM unnest(p.proconfig) s WHERE s='search_path=pg_catalog') AS fixed_path
 FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname IN ('il_partner_write') ORDER BY 1`)
  ).rows;
  expect(functions).toEqual(
    ["il_partner_write"].map((name) => ({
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
 has_any_column_privilege(role_name::name,'il_private.partner_events','SELECT,INSERT,UPDATE')
 OR has_table_privilege(role_name::name,'il_private.partner_events','DELETE,TRUNCATE')`);
  expect(access.rows).toEqual([]);
});
