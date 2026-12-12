import { describe, it, expect, vi } from "vitest";
import { IndexedDbStore } from "../../app/lib/storage";
import { DemoService } from "../../app/lib/service";
import { createSeed, DEMO_PASSWORD } from "../../app/lib/seed";
import { MemorySession, now } from "../helpers";
import { createSeed as createLegacySeed } from "../fixtures/legacy-v1/seed";
import { Database } from "../../app/lib/domain";
import { generateReport, reportCsv } from "../../app/lib/reporting";
const key = () => crypto.randomUUID();
async function setup() {
  const store = new IndexedDbStore(`final-${key()}`);
  await store.replace(await createSeed(now));
  const service = new DemoService(store, new MemorySession(), () => now);
  await service.signIn("coordinator@example.test", DEMO_PASSWORD);
  return { store, service };
}

describe("final review: account revocation and posting policy", () => {
  it("FR-01 revokes a faculty session even if deactivated and reactivated before it next refreshes", async () => {
    const { store, service } = await setup();
    const input = {
      type: "faculty.save" as const,
      name: "Synthetic Final Adviser",
      email: "final-faculty@example.test",
      active: true,
    };
    const id = await service.execute(input, key());
    const otherSession = new MemorySession();
    const other = new DemoService(store, otherSession, () => now);
    await other.signIn(input.email, DEMO_PASSWORD);
    const old = structuredClone(otherSession.value);
    await service.execute({ ...input, id, active: false }, key());
    await service.execute({ ...input, id, active: true }, key());
    expect(await other.currentAccount()).toBeNull();
    expect(otherSession.value).toBeNull();
    expect(
      (await store.read()).accounts.find((a) => a.id === old?.accountId)
        ?.credentialVersion,
    ).toBeGreaterThan(old!.credentialVersion!);
  });
  for (const kind of ["student", "faculty", "supervisor"] as const)
    it(`FR-01 administrative ${kind} email changes revoke sessions and outstanding reset links`, async () => {
      const { store, service } = await setup();
      let accountEmail = "student@example.test",
        id = "2024-0001";
      if (kind === "faculty") {
        accountEmail = "faculty@example.test";
        id = "fac-1";
      }
      if (kind === "supervisor") {
        accountEmail = "supervisor@example.test";
        id = "supervisor-1";
      }
      const session = new MemorySession(),
        other = new DemoService(store, session, () => now);
      await other.signIn(accountEmail, DEMO_PASSWORD);
      const token = await other.access(
        { type: "password.request", email: accountEmail },
        key(),
      );
      const email = `revised-${kind}@example.test`;
      const db = await store.read();
      if (kind === "student") {
        await service.signIn("faculty@example.test", DEMO_PASSWORD);
        const student = db.students.find((s) => s.id === id)!;
        await service.execute(
          { type: "student.save", id, input: { ...student, email } },
          key(),
        );
      }
      if (kind === "faculty")
        await service.execute(
          {
            type: "faculty.save",
            id,
            name: "Revised Synthetic Adviser",
            email,
            active: true,
          },
          key(),
        );
      if (kind === "supervisor")
        await service.execute(
          {
            type: "supervisor.save",
            id,
            input: {
              companyId: "company-1",
              name: "Morgan Demo",
              phone: "000-555-0178",
              email,
              active: true,
              role: "Intern Supervisor",
            },
          },
          key(),
        );
      expect(await other.currentAccount()).toBeNull();
      await expect(
        other.access(
          {
            type: "password.reset",
            token,
            email,
            password: "Another!2026",
            confirmPassword: "Another!2026",
          },
          key(),
        ),
      ).rejects.toThrow(/used|invalid|expired/);
      await expect(other.signIn(accountEmail, DEMO_PASSWORD)).rejects.toThrow(
        /Invalid/,
      );
      await other.signIn(email, DEMO_PASSWORD);
    });
  it("FR-01 invalidates an outstanding recovery request when an administrator changes the registered email", async () => {
    const { store, service } = await setup();
    const token = await service.access(
      { type: "password.request", email: "student@example.test" },
      key(),
    );
    await service.signIn("faculty@example.test", DEMO_PASSWORD);
    const s = (await store.read()).students.find((s) => s.id === "2024-0001")!;
    await service.execute(
      {
        type: "student.save",
        id: s.id,
        input: { ...s, email: "administratively-updated@example.test" },
      },
      key(),
    );
    await expect(
      service.access(
        {
          type: "password.reset",
          token,
          email: "administratively-updated@example.test",
          password: "Changed!2026",
          confirmPassword: "Changed!2026",
        },
        key(),
      ),
    ).rejects.toThrow(/used|expired|invalid/);
  });
  it("FR-04 activation enforces the documented current-MOA prerequisite and preserves rejected state", async () => {
    const { store, service } = await setup();
    await service.execute(
      { type: "opportunity.activate", id: "opp-1", active: false },
      key(),
    );
    const c = (await store.read()).companies.find((c) => c.id === "company-1")!;
    await service.execute(
      { type: "company.save", id: c.id, input: { ...c, moaEnd: "2026-11-18" } },
      key(),
    );
    const before = await store.read();
    await expect(
      service.execute(
        { type: "opportunity.activate", id: "opp-1", active: true },
        key(),
      ),
    ).rejects.toThrow(/MOA|partnership/);
    expect(await store.read()).toEqual(before);
  });
});

describe("final review: genuine original-version data", () => {
  it("preserves the exact old seed records, credentials, files, certificates and official totals; never invents an administrator", async () => {
    const legacy = await createLegacySeed(now);
    const store = new IndexedDbStore(`genuine-v1-${key()}`);
    await store.replace(legacy as Database);
    const [a, b] = await Promise.all([store.read(), store.read()]);
    expect(a).toEqual(b);
    expect(a.schemaVersion).toBe(2);
    expect(a.accounts.map((x) => x.id)).toEqual(
      legacy.accounts.map((x) => x.id),
    );
    for (const x of legacy.accounts)
      expect(a.accounts.find((y) => x.id === y.id)?.verifier).toBe(x.verifier);
    for (const k of [
      "faculty",
      "companies",
      "applications",
      "placements",
      "submissions",
      "certificates",
      "preferences",
      "receipts",
    ] as const)
      expect(a[k]).toEqual(legacy[k]);
    expect(a.accounts.some((x) => x.role === "Company Supervisor")).toBe(false);
    expect(
      a.accounts.filter((x) => x.role === "Intern Supervisor").map((x) => x.id),
    ).toEqual(
      legacy.accounts
        .filter((x) => x.role === "Company Supervisor")
        .map((x) => x.id),
    );
    for (const p of legacy.placements) {
      const before = legacy.reports
        .filter((r) => r.placementId === p.id && r.status === "Reviewed")
        .reduce((n, r) => n + r.hours, 0);
      const after = a.reports
        .filter((r) => r.placementId === p.id && r.status === "Approved")
        .reduce((n, r) => n + r.hours, 0);
      expect(after).toBe(before);
    }
    const service = new DemoService(store, new MemorySession(), () => now);
    await service.signIn("coordinator@example.test", DEMO_PASSWORD);
    for (const f of legacy.files) {
      const actual = await service.attachment(f.id);
      expect(actual.size).toBe(f.size);
      expect(new Uint8Array(await actual.blob.arrayBuffer())).toEqual(
        new Uint8Array(await f.blob.arrayBuffer()),
      );
    }
    const stable = await store.read();
    await store.read();
    expect(await store.read()).toEqual(stable);
  });
  it("keeps the original version-one snapshot intact when its atomic upgrade write fails", async () => {
    const legacy = await createLegacySeed(now),
      name = `genuine-fail-${key()}`,
      store = new IndexedDbStore(name);
    await store.replace(legacy as Database);
    const spy = vi
      .spyOn(IDBObjectStore.prototype, "put")
      .mockImplementation(() => {
        throw new DOMException(
          "Synthetic upgrade failure",
          "QuotaExceededError",
        );
      });
    await expect(store.read()).rejects.toThrow();
    spy.mockRestore();
    const raw = await new Promise<Database>((resolve, reject) => {
      const r = indexedDB.open(name, 1);
      r.onsuccess = () => {
        const tx = r.result.transaction("state", "readonly");
        const get = tx.objectStore("state").get("snapshot");
        get.onsuccess = () => resolve(get.result);
        tx.oncomplete = () => r.result.close();
        tx.onabort = () => reject(tx.error);
      };
      r.onerror = () => reject(r.error);
    });
    expect(raw).toEqual(legacy);
    expect((await store.read()).schemaVersion).toBe(2);
  });
});

describe("final review: new command concurrency and retry intent", () => {
  it("serializes activation, attendance, progress and posting decisions and rejects stale assignments", async () => {
    const { store, service } = await setup();
    const other = new DemoService(store, new MemorySession(), () => now);
    await other.signIn("coordinator@example.test", DEMO_PASSWORD);
    await service.signIn("faculty@example.test", DEMO_PASSWORD);
    const student = await service.execute(
      {
        type: "student.save",
        input: {
          studentNumber: "FINAL-RACE",
          firstName: "Race",
          lastName: "Synthetic",
          email: "final-race@example.test",
          program: "BS Computer Science",
          yearLevel: "4th Year",
          section: "4-A",
          academicYear: "2026-2027",
        },
      },
      key(),
    );
    const token = await service.execute(
      { type: "account.invite", studentId: student },
      key(),
    );
    const activation = {
      type: "account.activate" as const,
      token,
      studentNumber: "FINAL-RACE",
      email: "final-race@example.test",
      password: "Activated!2026",
      confirmPassword: "Activated!2026",
    };
    const activate = await Promise.allSettled([
      service.access(activation, key()),
      other.access(activation, key()),
    ]);
    expect(activate.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(
      (await store.read()).students.filter((s) => s.id === student),
    ).toHaveLength(1);
    await service.signIn("coordinator@example.test", DEMO_PASSWORD);
    const attendance = {
      type: "attendance.create" as const,
      placementId: "PL-001",
      date: "2026-11-09",
      hours: 0.25,
      activity: "Concurrent synthetic attendance",
    };
    const attempts = await Promise.allSettled([
      service.execute(attendance, key()),
      other.execute(attendance, key()),
    ]);
    expect(attempts.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const records = (await store.read()).attendance!.filter(
      (a) => a.date === attendance.date,
    );
    expect(records).toHaveLength(1);
    const report = await service.execute(
      {
        type: "report.weekly",
        placementId: "PL-001",
        fromDate: attendance.date,
        toDate: attendance.date,
        attendanceIds: [records[0].id],
        tasks: "Concurrent synthetic review",
      },
      key(),
    );
    const reviewer1 = new DemoService(store, new MemorySession(), () => now),
      reviewer2 = new DemoService(store, new MemorySession(), () => now);
    await reviewer1.signIn("supervisor@example.test", DEMO_PASSWORD);
    await reviewer2.signIn("supervisor@example.test", DEMO_PASSWORD);
    const initial = (await store.read()).reports
      .filter((r) => r.placementId === "PL-001" && r.status === "Approved")
      .reduce((n, r) => n + r.hours, 0);
    const decision = {
      type: "report.decide" as const,
      id: report,
      decision: "Approved" as const,
      remarks: "Synthetic hours validated",
    };
    const approvals = await Promise.allSettled([
      reviewer1.execute(decision, key()),
      reviewer2.execute(decision, key()),
    ]);
    expect(approvals.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const db = await store.read();
    expect(db.reports.find((r) => r.id === report)?.history).toHaveLength(2);
    expect(
      db.reports
        .filter((r) => r.placementId === "PL-001" && r.status === "Approved")
        .reduce((n, r) => n + r.hours, 0),
    ).toBe(initial + 0.25);
    const admin1 = new DemoService(store, new MemorySession(), () => now),
      admin2 = new DemoService(store, new MemorySession(), () => now);
    await admin1.signIn("company@example.test", DEMO_PASSWORD);
    await admin2.signIn("company@example.test", DEMO_PASSWORD);
    const posting = {
      type: "opportunity.decide" as const,
      id: "opp-3",
      stage: "Company" as const,
      decision: "Approved" as const,
      remarks: "Company reviewed synthetic posting",
    };
    const keys = [key(), key()],
      postingAttempts = await Promise.allSettled([
        admin1.execute(posting, keys[0]),
        admin2.execute(posting, keys[1]),
      ]);
    expect(
      postingAttempts.filter((r) => r.status === "fulfilled"),
    ).toHaveLength(1);
    const winner = postingAttempts.findIndex((r) => r.status === "fulfilled");
    const saved = await store.read();
    expect(
      saved.opportunities.find((o) => o.id === "opp-3")?.decisions,
    ).toHaveLength(1);
    expect(await admin1.execute(posting, keys[winner])).toBe("opp-3");
    expect(await store.read()).toEqual(saved);
    await expect(
      admin1.execute({ ...posting, remarks: "Different intent" }, keys[winner]),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    const revision = saved.revision;
    await service.execute(
      {
        type: "requirement.save",
        input: {
          name: "Final conflict fixture",
          description: "Synthetic optional definition",
          classification: "Optional",
          phase: "Before Internship",
        },
      },
      key(),
    );
    const before = await store.read();
    await expect(
      other.execute(
        { type: "faculty.assign", studentId: "2024-0005", adviserId: "fac-2" },
        key(),
        revision,
      ),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await store.read()).toEqual(before);
  });
});

describe("final report-state reconciliation", () => {
  it("FR-06 filters and exports derived Filled and both pending posting stages from actual mutations", async () => {
    const { store, service } = await setup();
    await service.execute(
      {
        type: "placement.create",
        input: {
          applicationId: "app-002",
          adviserId: "fac-1",
          supervisorId: "supervisor-1",
          startDate: "2026-11-19",
          endDate: "2026-12-19",
          requiredHours: 8,
        },
      },
      key(),
    );
    const filters = {
      category: "Opportunities" as const,
      academicYear: "2026-2027",
      companyId: "",
      status: "Filled",
    };
    let db = await store.read();
    const filled = generateReport(db, filters, now.toISOString());
    expect(filled.rows).toHaveLength(1);
    expect(filled.rows[0]).toContain("Software Development Intern");
    expect(filled.rows[0][4]).toBe("Filled");
    expect(reportCsv(filled)).toContain('"Filled"');
    expect(reportCsv(filled)).not.toContain('"Active"');
    expect(filled.totals["Remaining slots"]).toBe(0);
    expect(
      generateReport(
        db,
        { ...filters, status: "Active" },
        now.toISOString(),
      ).rows.map((r) => r[0]),
    ).toEqual(["Design Intern"]);
    expect(
      generateReport(
        db,
        { ...filters, status: "Pending Approval" },
        now.toISOString(),
      ).rows.map((r) => r[0]),
    ).toEqual(["Data Support Intern"]);
    await service.signIn("company@example.test", DEMO_PASSWORD);
    await service.execute(
      {
        type: "opportunity.decide",
        id: "opp-3",
        stage: "Company",
        decision: "Approved",
        remarks: "Synthetic company approval",
      },
      key(),
    );
    db = await store.read();
    expect(
      generateReport(
        db,
        { ...filters, status: "Pending Approval - Coordinator" },
        now.toISOString(),
      ).rows.map((r) => r[0]),
    ).toEqual(["Data Support Intern"]);
    expect(
      generateReport(
        db,
        { ...filters, status: "Pending Approval" },
        now.toISOString(),
      ).rows,
    ).toHaveLength(1);
    expect(
      generateReport(
        db,
        { ...filters, status: "Deactivated" },
        now.toISOString(),
      ).rows.map((r) => r[0]),
    ).toEqual(["Archived Support Intern"]);
  });
});
