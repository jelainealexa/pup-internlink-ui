// Synthetic data only. Default runs a rollback rehearsal. Pass --apply to persist.
import { createClient } from "@supabase/supabase-js";
import { randomUUID, createHash, randomBytes } from "node:crypto";
import { strict as assert } from "node:assert";
import pg from "pg";
import fs from "node:fs";
import { auditOptions } from "./supabase-catalog.mjs";
const apply = process.argv.includes("--apply");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
assert.equal(url, "https://ioeakvlajwsouwtdbcoh.supabase.co");
assert.equal(process.env.INTERNLINK_STUDENT_MODE, "synthetic");
assert.equal(process.env.INTERNLINK_PARTNER_MODE, "synthetic");
const bucket = createClient(url, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
}).storage.from("requirements");
const db = new pg.Client(auditOptions(process.env, true));
await db.connect();
const query = (sql, params = []) => db.query(sql, params);
async function one(sql, ...params) {
  const r = await query(sql, params);
  assert.equal(r.rowCount, 1);
  return Object.values(r.rows[0])[0];
}
const hash = (data) => createHash("sha256").update(data).digest("hex");
const files = [],
  passwords = {},
  local = ".env.seed-activation.json";
let step = "guard",
  committing = false,
  issued = false,
  started = false;
const rpc = (name, actor, cmd, id = randomUUID()) =>
  one("select public.il_" + name + "($1,$2,$3)", actor, id, cmd);
async function reject(code, callback) {
  await query("savepoint invalid");
  try {
    await callback();
    assert.fail("Unexpected success");
  } catch (e) {
    if (e.code !== code) throw e;
  }
  await query("rollback to invalid;release invalid");
  console.log("Rejected", step, code);
}
async function seed() {
  assert(await one("select pg_try_advisory_lock(74186201)"));
  if (
    await one(
      "select exists(select from public.companies where contact_email='lab1@example.test')",
    )
  ) {
    console.log("Seed already installed, no changes.");
    return;
  }
  assert(!fs.existsSync(local));
  const who = (prefix) =>
    one(
      "select user_id from public.users where email=$1 and account_status='active' and auth_user_id is not null",
      prefix + "@example.test",
    );
  const co = await who("coordinator"),
    fac = await who("faculty"),
    sup = await who("supervisor"),
    company = await who("company");
  const main = await one(
    "select company_id from companies join company_staff using(company_id) where user_id=$1 and contact_email='partner-demo@example.test'",
    company,
  );
  const day = (n) => one("select (public.internlink_today()+$1::int)::text", n);
  const today = await day(0),
    yesterday = await day(-1);
  const students = [];
  const reqs = (
    await query(
      "select requirement_id as id,requirement_name as name,phase from requirements where is_mandatory order by 1",
    )
  ).rows;
  assert(reqs.length >= 5);
  for (let i = 1; i <= 5; i++)
    students.push(await who("student" + (i === 1 ? "" : i)));
  assert.equal(
    await one(
      "select count(*)::int from students where user_id=any($1)",
      students,
    ),
    1,
  );
  assert.equal(
    await one("select count(*)::int from company_staff where user_id=any($1)", [
      sup,
      await who("company2"),
      await who("supervisor2"),
    ]),
    0,
  );
  const titles = [
    "Interface Design",
    "Data Quality",
    "Service Desk",
    "Cloud Operations",
    "Web Development",
    "Technical Writing",
    "Mobile Testing",
    "Product Support",
    "Data Visualization",
    "Systems Analysis",
  ];
  const docs = [];
  for (const [i, uid] of students.entries()) {
    for (const req of reqs) {
      if (i < 2 && req.phase === "after") continue;
      for (const draft of req.id === 1 ? [true, false] : [false]) {
        const text = Buffer.from(
          [
            "INTERNLINK - FICTIONAL TEST DOCUMENT",
            req.name,
            titles[i],
            "Sample " + (i + 1),
            draft ? "Draft for revision" : "Reviewed copy",
            "No personal records or official certification.",
          ].join("\n"),
        );
        const id = randomUUID(),
          object =
            "students/" +
            uid +
            "/" +
            req.id +
            "/" +
            id +
            "-" +
            hash(text) +
            ".txt";
        docs.push({ uid, id, object, text, req, draft });
      }
    }
  }
  step = "private sample uploads";
  // Retry only our own newly generated paths. Verify ambiguous upload responses.
  for (const d of docs) {
    files.push(d.object);
    for (let n = 0; n < 5; n++) {
      const res = await bucket
        .upload(d.object, d.text, { contentType: "text/plain", upsert: false })
        .catch((error) => ({ error }));
      if (
        !res.error ||
        (await one(
          "select exists(select from storage.objects where bucket_id='requirements' and name=$1 and (metadata->>'size')::int=$2)",
          d.object,
          d.text.length,
        ))
      )
        break;
      if (n === 4) throw res.error;
    }
  }
  console.log(files.length, "private samples uploaded");
  await query("begin;set local timezone='UTC';set local lock_timeout='5s'");
  started = true;
  step = "faculty and sections";
  for (let i = 1; i <= 2; i++)
    await rpc("faculty_write", co, {
      type: "faculty.save",
      facultyNumber: "LAB-F00" + i,
      departmentCode: "SYN",
      firstName: ["Ada", "Lino"][i - 1],
      lastName: "Fixture",
      status: "pending",
      email: "lab-adviser" + i + "@example.test",
    });
  for (let i = 2; i <= 5; i++)
    await rpc("faculty_write", co, {
      type: "faculty.assign-section",
      facultyNumber: i === 5 ? "SYN-F003" : "SYN-F002",
      revision: "new",
      program: "BSIT",
      year: 4,
      section: "LAB" + i,
    });
  step = "enroll and pre-register";
  for (let i = 1; i <= 5; i++) {
    if (i > 1)
      await query(
        "insert into students(student_no,user_id,user_role,program_code,year_level,section) values($1,$2,'student','BSIT',4,$3)",
        ["2099-9600" + i + "-MN-0", students[i - 1], "LAB" + Math.min(i, 4)],
      );
    const entry = {
      studentNumber: "2099-9700" + i + "-MN-0",
      email: "lab-student" + i + "@example.test",
      firstName: ["Maya", "Jules", "Sam", "Kai", "Remy"][i - 1],
      lastName: "Sample",
      program: "BSIT",
      yearLevel: 4,
      section: i === 1 ? "T95816" : "LAB" + i,
    };
    const password = randomBytes(32).toString("base64url");
    await one(
      "select public.il_register_student($1,$2,$3,$4)",
      i === 5 ? await who("faculty2") : fac,
      randomUUID(),
      entry,
      hash(password),
    );
    passwords[entry.email] = {
      studentNumber: entry.studentNumber,
      defaultPassword: password,
    };
  }
  step = "partners";
  const partner = (actor, cmd) => rpc("partner_write", actor, cmd);
  const companies = [main];
  for (let i = 1; i <= 5; i++) {
    const cid = await partner(co, {
      type: "company.create",
      name:
        ["Lantern", "Cobalt", "Orbit", "Ripple", "Vista"][i - 1] + " Demo Labs",
      address: "Sample Campus, Building " + i,
      email: "lab" + i + "@example.test",
      moaStart: await day(-90),
      moaEnd: await day([180, 15, 365, -2, 60][i - 1]),
      active: i !== 5,
    });
    companies.push(cid);
    if (i > 1)
      await partner(co, {
        type: "staff.create",
        companyId: cid,
        role: "company",
        firstName: "Sample",
        lastName: "Manager " + i,
        email: "lab-manager" + i + "@example.test",
        position: "Manager",
        department: "Operations",
      });
  }
  async function staff(user, role, cid) {
    return one(
      "insert into company_staff(user_id,user_role,company_id,company_position,company_department) values($1,$2,$3,'Team lead','Technology') returning staff_id",
      user,
      role,
      cid,
    );
  }
  const mentor = await staff(sup, "supervisor", main),
    other = await who("company2");
  await staff(other, "company", companies[1]);
  const mentor2 = await staff(
    await who("supervisor2"),
    "supervisor",
    companies[1],
  );
  step = "posting workflow";
  const postings = [];
  for (const [i, title] of titles.entries()) {
    const second = i === 9,
      actor = second ? other : company,
      companyId = second ? companies[1] : main;
    const postingId = await partner(actor, {
      type: "posting.create",
      companyId,
      supervisorId: second ? mentor2 : mentor,
      title: title + " Intern (Demo)",
      slots: i + 2,
      description:
        "Practice " + title.toLowerCase() + " in a supervised sandbox.",
      skills: "Communication, documentation",
      qualifications: "BSIT student",
      responsibilities: "Complete weekly exercises and document results.",
      hours: i < 2 ? 400 : 8,
      location: "Demo Campus",
      mode: ["hybrid", "onsite", "remote"][i % 3],
      deadline: await day(30 + i),
      programCodes: ["BSIT"],
    });
    postings.push(postingId);
    const move = async (actor, type) =>
      partner(actor, {
        type,
        companyId,
        postingId,
        version: await one(
          "select updated_at::text from internship_opportunities where opportunity_id=$1",
          postingId,
        ),
        remarks: "Please clarify learning outcomes.",
      });
    if (i !== 6) await move(actor, "posting.approve");
    if (i !== 6 && i !== 7)
      await move(co, i === 8 ? "posting.reject" : "posting.approve");
    if (i < 6 || second) await move(actor, "posting.activate");
  }

  async function decide(actor, kind, id, decision) {
    const version = await one(
      "select version from il_private.review_scope where actor=$1 and kind=$2 and id=$3",
      actor,
      kind,
      id,
    );
    return rpc("decide_review", actor, {
      kind,
      id,
      decision,
      version,
      reason:
        decision === "accepted"
          ? "Reviewed sample"
          : "Please revise the sample and resubmit.",
    });
  }
  async function submit(d, decision) {
    const { uid, id, object, req } = d;
    const version = await one(
      "select (select updated_at::text from student_submissions join students using(student_no) where user_id=$1 and requirement_id=$2)",
      uid,
      req.id,
    );
    const result = await rpc(
      "student_action",
      uid,
      { type: "submit", object, id: req.id, version },
      id,
    );
    if (decision) await decide(fac, "requirement", result, decision);
  }
  const applyFor = async (uid, id) =>
    rpc("student_action", uid, {
      type: "apply",
      id,
      version: await one(
        "select updated_at::text from internship_opportunities where opportunity_id=$1",
        id,
      ),
    });
  const otherSupervisor = await who("supervisor2");
  for (const [i, uid] of students.entries()) {
    step = "pre-placement documents " + i;
    const own = docs.filter((d) => d.uid === uid);
    for (const d of own.filter((d) => d.req.phase === "before"))
      await submit(d, d.draft ? "rejected" : "accepted");
    step = "applications " + i;
    const alternate = await applyFor(uid, postings[5]);
    await decide(company, "application", alternate, "rejected");
    const id = await applyFor(uid, postings[i]);
    step = "company decision " + i;
    await decide(company, "application", id, "accepted");
    step = "placement " + i;
    const version = await one(
      "select version from il_private.placement_candidates where id=$1 and blocker is null",
      id,
    );
    const placement = await rpc("write_placement", co, {
      type: "create",
      id,
      version,
      start: yesterday,
      end: await day(i < 2 ? 90 : 1),
      hours: i < 2 ? 400 : 8,
    });
    step = "attendance " + i;
    const log = {
      type: "log",
      placement,
      date: yesterday,
      start: "08:00",
      finish: "17:00",
      pause: 60,
      activity:
        "Completed a supervised " + titles[i].toLowerCase() + " exercise.",
    };
    const rid = randomUUID();
    await rpc("write_attendance", uid, log, rid);
    await rpc("write_attendance", uid, log, rid);
    const record = (
      await one("select public.il_attendance($1)", sup)
    ).records.find((r) => r.placement === placement);
    const review = {
      type: "review",
      placement,
      id: record.id,
      version: record.version,
      decision: "approved",
      remarks: "Verified exercise hours.",
    };
    if (!i) {
      step = "wrong supervisor";
      await reject("42501", () =>
        rpc("write_attendance", otherSupervisor, review),
      );
      step = "stale revision";
      await reject("40001", () =>
        rpc("write_attendance", sup, { ...review, version: "stale" }),
      );
      step = "changed request replay";
      await reject("23505", () =>
        rpc("write_attendance", uid, { ...log, pause: 45 }, rid),
      );
    }
    if (i !== 0) await rpc("write_attendance", sup, review);
    step = "weekly report " + i;
    const week = async () =>
      (await one("select public.il_weekly($1)", uid)).weeks.find(
        (w) => w.placement === placement,
      );
    const current = await week();
    const report = {
      type: "submit",
      placement,
      week: current.week,
      text: log.activity + " Documented findings and planned the next review.",
      version: current.version,
    };
    await rpc("write_weekly", uid, report);
    if (i !== 0)
      await rpc("write_weekly", sup, {
        ...report,
        type: "review",
        decision: i === 1 ? "rejected" : "approved",
        text: i === 1 ? "Add your test results." : "Clear summary.",
        version: (await week()).version,
      });
    step = "remaining submissions " + i;
    for (const d of own.filter((d) => d.req.phase !== "before"))
      await submit(d, i === 0 ? null : i === 1 ? "rejected" : "accepted");
    const finish = async (actor, type, extra = {}) =>
      rpc("write_completion", actor, {
        type,
        placement,
        version: await one(
          "select version from il_private.completion_state where id=$1",
          placement,
        ),
        ...extra,
      });
    if (!i) {
      step = "premature completion";
      await reject("23514", () => finish(sup, "approve"));
    } else if (i === 1) {
      step = "open shift";
      await rpc("write_attendance", uid, { type: "in", placement });
    } else {
      step = "completion " + i;
      await finish(sup, "approve");
      const evaluation = {
        date: today,
        score: 84 + i,
        comments: "Demonstrated reliable documentation and teamwork.",
      };
      if (i === 2) {
        step = "invalid evaluation";
        await reject("23514", () =>
          finish(sup, "evaluate", { ...evaluation, score: 0 }),
        );
        step = "missing evaluations";
        await reject("23514", () => finish(fac, "complete"));
      }
      step = "paired evaluations " + i;
      await finish(sup, "evaluate", evaluation);
      await finish(fac, "evaluate", {
        ...evaluation,
        score: 91 + i,
        comments: "Met the learning objectives for this exercise.",
      });
      await finish(fac, "complete");
      await finish(co, "certificate", {
        date: today,
        number: "LAB-2099-00" + i,
      });
    }
    step = "account defaults";
    const {
      first,
      last,
      preferences,
      version: revision,
    } = await one("select public.il_account($1)", uid);
    await rpc("save_account", uid, {
      first,
      last,
      preferences,
      version: revision,
    });
  }
  step = "verify role queries";
  for (const email of Object.keys(passwords)) {
    const p = passwords[email];
    assert(
      await one(
        "select public.il_student_ticket($1,$2,$3)",
        p.studentNumber,
        email,
        hash(p.defaultPassword),
      ),
    );
  }
  for (const actor of [co, fac, sup, company, ...students]) {
    assert(await one("select public.il_account($1)", actor));
    assert(await one("select public.il_placements($1)", actor));
  }
  for (const uid of students)
    assert(await one("select public.il_student_dashboard($1)", uid));
  assert.equal(
    await one(
      "select count(*)::int from internship_placements join applications using(application_id) join students using(student_no) where user_id=any($1) and placement_status='completed'",
      students,
    ),
    3,
  );
  assert.equal(
    await one(
      "select count(*)::int from storage.objects where bucket_id='requirements' and name=any($1)",
      files,
    ),
    files.length,
  );
  if (apply) {
    step = "write local activation file";
    fs.writeFileSync(local, JSON.stringify(passwords, null, 2), {
      flag: "wx",
      mode: 0o600,
    });
    issued = true;
    step = "commit";
    committing = true;
    await query("commit");
    started = false;
    console.log("Committed mock records. Activation details saved locally.");
  } else console.log("Rehearsal passed");
}
try {
  await seed();
} catch (error) {
  console.error(
    "Stopped at",
    step,
    error.name,
    error.cause?.code,
    error.code,
    error.constraint,
    error.statusCode,
    error.where
      ?.split("\n")
      .filter((line) => line.startsWith("PL/pgSQL"))
      .at(-1),
  );
  process.exitCode = 1;
} finally {
  if (!committing) {
    if (started) await query("rollback");
    if (issued) fs.unlinkSync(local);
    if (files.length) {
      for (let n = 0; n < 3; n++) {
        const result = await bucket.remove(files).catch((error) => ({ error }));
        if (!result.error) break;
      }
      if (
        await one(
          "select count(*)::int from storage.objects where bucket_id='requirements' and name=any($1)",
          files,
        )
      ) {
        console.error("Check sample cleanup", files);
        process.exitCode = 1;
      } else console.log("Temporary files removed");
    }
  }
  await db.end();
}
