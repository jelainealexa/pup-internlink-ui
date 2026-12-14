import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, afterAll, expect, it } from "vitest";
const db = new PGlite();
beforeAll(async () => {
  await db.exec(`
 CREATE TYPE user_role AS ENUM ('faculty','student','company','supervisor');
 CREATE TYPE account_status AS ENUM ('active','pending','inactive','suspended');
 CREATE TABLE users(user_id int primary key, user_role user_role not null, email varchar(150), first_name varchar(100), last_name varchar(100), account_status account_status);
 CREATE TABLE departments(department_code varchar(10) primary key);
 CREATE TABLE faculties(faculty_no varchar(12) primary key,user_id int,user_role user_role,department_code varchar(10),is_coordinator boolean);
 ALTER TABLE users ADD CONSTRAINT uq_users_id_role UNIQUE(user_id,user_role);
ALTER TABLE faculties ADD CONSTRAINT uq_faculty_user_id UNIQUE(user_id),
 ADD CONSTRAINT fk_faculty_users FOREIGN KEY(user_id,user_role) REFERENCES users(user_id,user_role),
 ADD CONSTRAINT fk_faculty_departments FOREIGN KEY(department_code) REFERENCES departments(department_code);
CREATE TABLE section_assignments(faculty_no varchar(12));
 CREATE TABLE students(adviser_id varchar(12));
 CREATE VIEW v_students AS SELECT adviser_id FROM students;
 CREATE TABLE internship_placements(adviser_id varchar(12),placement_status text);
 INSERT INTO departments VALUES ('CS');
 INSERT INTO users VALUES (1,'faculty','adviser@example.test','Test','Adviser','active'),(2,'student','student@example.test','Test','Student','active'),(3,'faculty','staff@example.test','Test','Staff','pending');
 INSERT INTO faculties VALUES ('F01',1,'faculty','CS',false);
 `);
  await db.exec(readFileSync("supabase/drafts/faculty-integrity.sql", "utf8"));
}, 30000);
afterAll(async () => {
  await db.close();
});
it.each([
  [
    "INSERT INTO users VALUES(4,'faculty','ADVISER@example.test','Test','Test','pending')",
    "23505",
  ],
  ["INSERT INTO faculties VALUES('F02',1,'faculty','CS',false)", "23505"],
  ["INSERT INTO faculties VALUES('F02',2,'faculty','CS',false)", "23503"],
  ["INSERT INTO faculties VALUES('F02',3,'faculty','BAD',false)", "23503"],
  ["UPDATE users SET first_name=' ' WHERE user_id=1", "23514"],
  ["UPDATE users SET user_role='student' WHERE user_id=1", "23503"],
])("database rejects invalid mapping %s", async (sql, code) => {
  await expect(db.exec(sql)).rejects.toMatchObject({ code });
});
it.each(["section_assignments", "students", "internship_placements"])(
  "blocks deactivation for %s",
  async (table) => {
    await db.exec(
      "INSERT INTO " +
        table +
        " VALUES ('F01'" +
        (table === "internship_placements" ? ",'active'" : "") +
        ")",
    );
    try {
      await expect(
        db.exec("UPDATE users SET account_status='inactive' WHERE user_id=1"),
      ).rejects.toMatchObject({ code: "23514" });
    } finally {
      await db.exec("DELETE FROM " + table);
    }
  },
);
it("completed placement does not prevent deactivation", async () => {
  await db.exec(
    "INSERT INTO internship_placements VALUES ('F01','completed'); UPDATE users SET account_status='inactive' WHERE user_id=1",
  );
  expect(
    (await db.query("SELECT account_status FROM users WHERE user_id=1")).rows,
  ).toEqual([{ account_status: "inactive" }]);
});
