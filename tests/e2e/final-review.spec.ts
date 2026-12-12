import { test, expect } from "@playwright/test";
import { createSeed as legacySeed } from "../fixtures/legacy-v1/seed";
import {
  auditLogin,
  auditLogout,
  auditSnapshot,
  auditDay,
  downloadBytes,
  auditPassword,
} from "./audit-helpers";

test("FR-02 My Interns follows placement year rather than hiding an earlier student cohort", async ({
  page,
}) => {
  await auditLogin(page);
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("pup-internlink-demo-v1", 1);
        request.onerror = reject;
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction("state", "readwrite");
          const store = tx.objectStore("state");
          const read = store.get("snapshot");
          read.onsuccess = () => {
            const y = new Date().getUTCFullYear();
            const student = read.result.students.find(
              (record: { id: string }) => record.id === "2024-0001",
            );
            student.academicYear = `${y - 1}-${y}`;
            store.put(read.result, "snapshot");
          };
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onabort = () => {
            db.close();
            reject(tx.error);
          };
        };
      }),
  );
  await auditLogout(page);
  await auditLogin(page, "supervisor@example.test");
  const card = page.getByRole("link", { name: /Total assigned interns$/ });
  await expect(card.locator("strong")).toHaveText("2");
  await card.click();
  await expect(page.locator("tbody tr")).toHaveCount(2);
  await expect(page.locator("tbody")).toContainText("Mira Demo");
  await page.reload();
  await expect(page.locator("tbody")).toContainText("Mira Demo");
});

test("FR-03 Active posting state and application availability have distinct accurate summaries", async ({
  page,
}) => {
  await auditLogin(page);
  await page.goto("/dashboard/partners/company-1/edit");
  await page.locator("[name=moaEnd]").fill(auditDay(-1));
  await page.getByRole("button", { name: "Save Partner", exact: true }).click();
  await expect(page.locator("h1")).toHaveText("Copper Finch Labs");
  await page.goto("/dashboard");
  const db = await auditSnapshot(page);
  const occupied = (id: string) =>
    db.placements.filter(
      (p) =>
        p.status !== "Terminated" &&
        db.applications.find((a) => a.id === p.applicationId)!.opportunityId ===
          id,
    ).length;
  const active = db.opportunities.filter(
    (o) => o.status === "Active" && occupied(o.id) < o.capacity,
  );
  const eligible = active.filter((o) => {
    const c = db.companies.find((c) => c.id === o.companyId)!;
    return (
      c.approved &&
      c.moaStart <= auditDay() &&
      c.moaEnd >= auditDay() &&
      o.supervisorIds?.some((id) => {
        const s = db.supervisors.find((s) => s.id === id)!;
        return db.accounts.find((a) => a.id === s.accountId)!.active;
      })
    );
  });
  const card = page.getByRole("link", {
    name: /Active internship opportunities$/,
  });
  await expect(card.locator("strong")).toHaveText(String(active.length));
  await card.click();
  await expect(page.getByLabel("Status", { exact: true })).toHaveValue(
    "Active",
  );
  await expect(page.locator("tbody tr")).toHaveCount(active.length);
  await page.goto("/dashboard/internships?available=true");
  await expect(page.locator("tbody tr")).toHaveCount(eligible.length);
});

test("final I: genuine original snapshot upgrades with retrievable attachments and deliberate administrator provisioning", async ({
  page,
}) => {
  const old = await legacySeed();
  const payload = {
    ...old,
    files: await Promise.all(
      old.files.map(async (f) => ({
        id: f.id,
        name: f.name,
        mime: f.mime,
        size: f.size,
        bytes: Array.from(new Uint8Array(await f.blob.arrayBuffer())),
      })),
    ),
  };
  await page.addInitScript((fixture) => {
    Reflect.set(
      window,
      "finalLegacyReady",
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("pup-internlink-demo-v1", 1);
        request.onupgradeneeded = () =>
          request.result.createObjectStore("state");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result,
            tx = db.transaction("state", "readwrite"),
            store = tx.objectStore("state"),
            read = store.get("snapshot");
          read.onsuccess = () => {
            if (read.result === undefined) {
              store.put(
                {
                  ...fixture,
                  files: fixture.files.map((f) => ({
                    id: f.id,
                    name: f.name,
                    mime: f.mime,
                    size: f.size,
                    blob: new Blob([new Uint8Array(f.bytes)], { type: f.mime }),
                  })),
                },
                "snapshot",
              );
            }
          };
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onabort = () => reject(tx.error);
        };
      }),
    );
  }, payload);
  await page.goto("/");
  await page.evaluate(() => Reflect.get(window, "finalLegacyReady"));
  expect((await auditSnapshot(page)).schemaVersion).toBe(1);
  await auditLogin(page);
  const after = await auditSnapshot(page);
  expect(after.schemaVersion).toBe(2);
  for (const k of [
    "students",
    "faculty",
    "companies",
    "applications",
    "placements",
    "submissions",
    "evaluations",
    "certificates",
  ] as const) {
    expect(after[k].map((x) => x.id)).toEqual(old[k].map((x) => x.id));
  }
  expect(after.placements).toEqual(old.placements);
  expect(after.certificates).toEqual(old.certificates);
  expect(
    after.accounts.filter((a) => a.role === "Company Supervisor"),
  ).toHaveLength(0);
  expect(
    after.accounts
      .filter((a) => a.role === "Intern Supervisor")
      .map((a) => a.id),
  ).toEqual(
    old.accounts
      .filter((a) => a.role === "Company Supervisor")
      .map((a) => a.id),
  );
  for (const p of old.placements) {
    const before = old.reports
      .filter((r) => r.placementId === p.id && r.status === "Reviewed")
      .reduce((n, r) => n + r.hours, 0);
    expect(
      after.reports
        .filter((r) => r.placementId === p.id && r.status === "Approved")
        .reduce((n, r) => n + r.hours, 0),
    ).toBe(before);
  }
  const hashes = await page.evaluate(
    () =>
      new Promise<Record<string, string>>((resolve, reject) => {
        const r = indexedDB.open("pup-internlink-demo-v1", 1);
        r.onsuccess = () => {
          const tx = r.result.transaction("state", "readonly"),
            get = tx.objectStore("state").get("snapshot");
          get.onsuccess = () =>
            resolve(
              Object.fromEntries(
                get.result.accounts.map(
                  (a: { id: string; verifier: string }) => [a.id, a.verifier],
                ),
              ),
            );
          tx.oncomplete = () => r.result.close();
          tx.onabort = () => reject(tx.error);
        };
        r.onerror = () => reject(r.error);
      }),
  );
  for (const a of old.accounts) expect(hashes[a.id]).toBe(a.verifier);
  const submission = old.submissions[0],
    file = payload.files.find((f) => f.id === submission.fileId)!;
  await page.goto(`/dashboard/requirements/submissions/${submission.id}`);
  expect(await downloadBytes(page)).toEqual(Buffer.from(file.bytes));
  await page.reload();
  expect(await downloadBytes(page)).toEqual(Buffer.from(file.bytes));
  expect((await auditSnapshot(page)).revision).toBe(after.revision);
  await page.goto("/dashboard/partners/company-1/supervisors/create");
  await page.locator("[name=role]").selectOption("Company Supervisor");
  await page
    .locator("[name=name]")
    .fill("Explicit Legacy Company Administrator");
  await page.locator("[name=email]").fill("legacy-admin@example.test");
  await page.locator("[name=phone]").fill("000-555-0179");
  await page
    .getByRole("button", { name: "Save supervisor", exact: true })
    .click();
  await expect(page.locator("h1")).toHaveText(
    "Explicit Legacy Company Administrator",
  );
  expect(
    (await auditSnapshot(page)).accounts.filter(
      (a) => a.role === "Company Supervisor",
    ),
  ).toHaveLength(1);
  await auditLogout(page);
  await auditLogin(page, "legacy-admin@example.test");
  await expect(page.locator("h1")).toHaveText(
    "Company Supervisor Dashboard",
  );
  await page.goto("/dashboard/students/create");
  await expect(
    page.getByRole("heading", { name: "Access denied", exact: true }),
  ).toBeVisible();
  await auditLogout(page);
  await auditLogin(page, "supervisor@example.test");
  await expect(page.locator("h1")).toHaveText("Intern Supervisor Dashboard");
});

test("final H: supported same-account tabs revoke together after a password change", async ({
  page,
  context,
}) => {
  await auditLogin(page, "student@example.test");
  const other = await context.newPage();
  await other.goto("/dashboard/placements/PL-001");
  await expect(other.locator("h1")).toHaveText("PL-001");
  await page.bringToFront();
  await page.goto("/dashboard/settings");
  const form = page.locator("form").filter({
    has: page.getByRole("button", { name: "Change Password", exact: true }),
  });
  await form.locator("[name=currentPassword]").fill(auditPassword);
  await form.locator("[name=newPassword]").fill("Revoked!2026");
  await form.locator("[name=confirmPassword]").fill("Revoked!2026");
  await form
    .getByRole("button", { name: "Change Password", exact: true })
    .click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await other.bringToFront();
  await expect(other.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await other.getByLabel("Email address").fill("student@example.test");
  await other.getByLabel("Password", { exact: false }).fill(auditPassword);
  await other.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(other.locator(".error-message")).toContainText(
    "Invalid email or password",
  );
  await other.getByLabel("Password", { exact: false }).fill("Revoked!2026");
  await other.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    other.getByRole("button", { name: "Log out", exact: true }),
  ).toBeVisible();
  await other.goto("/dashboard/placements/PL-001");
  await expect(other.locator("h1")).toHaveText("PL-001");
});

test("FR-05 the original student directory retains rendered hours and rendered-hour sorting alongside approval", async ({
  page,
}) => {
  await auditLogin(page);
  const db = await auditSnapshot(page);
  const total = (studentId: string) =>
    db.placements
      .filter(
        (p) =>
          db.applications.find((a) => a.id === p.applicationId)!.studentId ===
          studentId,
      )
      .reduce(
        (n, p) =>
          n +
          db.reports
            .filter((r) => r.placementId === p.id)
            .reduce((m, r) => m + r.hours, 0),
        0,
      );
  await page.goto("/dashboard/students");
  await expect(
    page.getByRole("columnheader", { name: "Rendered Hours", exact: true }),
  ).toBeVisible();
  const target = page.locator("tbody tr").filter({
    hasText: db.students.find((s) => s.id === "2024-0001")!.studentNumber,
  });
  await expect(target.locator('td[data-label="Rendered Hours"]')).toHaveText(
    String(total("2024-0001")),
  );
  await page.getByLabel("Sort by", { exact: true }).selectOption("hours");
  const expected = [...db.students]
    .sort((a, b) => total(b.id) - total(a.id))
    .map((s) => s.studentNumber);
  await expect(page.locator("tbody .directory-identity .cell-mono")).toHaveText(
    expected,
  );
  await expect(
    page.getByLabel("Sort by").locator("option[value=approvedHours]"),
  ).toHaveText("Approved Hours");
});

test("FR-06 posting reports expose staged approvals, Filled and Deactivated with matching CSV", async ({
  page,
}) => {
  await auditLogin(page);
  await page.goto("/dashboard/placements/create?application=app-002");
  await page.locator("[name=startDate]").fill(auditDay());
  await page.locator("[name=endDate]").fill(auditDay(30));
  await page.locator("[name=requiredHours]").fill("8");
  await page.locator("[name=adviserId]").selectOption("fac-1");
  await page.locator("[name=supervisorId]").selectOption("supervisor-1");
  await page.getByLabel("I reviewed the displayed", { exact: false }).check();
  await page
    .getByRole("button", { name: "Review and Save Placement", exact: true })
    .click();
  await expect(page).toHaveURL(/placements\/[^/?]+$/);
  const generate = async (status: string, expected: string[]) => {
    await page.goto("/dashboard/reports");
    await page.locator("[name=category]").selectOption("Opportunities");
    await page.getByText("More report filters", { exact: true }).click();
    await expect(
      page.locator(`[name=status] option[value="${status}"]`),
    ).toHaveCount(1);
    await page.locator("[name=status]").selectOption(status);
    await page
      .getByRole("button", { name: "Generate Report", exact: true })
      .click();
    await expect(
      page.locator(".generated-report tbody tr td:first-child"),
    ).toHaveText(expected);
  };
  await generate("Filled", ["Software Development Intern"]);
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV", exact: true }).click();
  const stream = await (await pending).createReadStream();
  const chunks: Buffer[] = [];
  for await (const c of stream!) chunks.push(Buffer.from(c));
  const csv = Buffer.concat(chunks).toString("utf8");
  expect(csv).toContain('"Filled"');
  expect(csv).toContain('"Software Development Intern"');
  expect(csv).not.toContain('"Active"');
  await generate("Active", ["Design Intern"]);
  await generate("Pending Approval - Company", ["Data Support Intern"]);
  await generate("Deactivated", ["Archived Support Intern"]);
  await auditLogout(page);
  await auditLogin(page, "company@example.test");
  await page.goto("/dashboard/internships/opp-3");
  await page.locator("[name=remarks]").fill("Synthetic report-stage approval");
  await page
    .getByRole("button", { name: "Save Company Posting Decision", exact: true })
    .click();
  await expect(page.locator(".feature-header")).toContainText(
    "Pending Approval - Coordinator",
  );
  await auditLogout(page);
  await auditLogin(page);
  await generate("Pending Approval - Coordinator", ["Data Support Intern"]);
  await generate("Pending Approval", ["Data Support Intern"]);
});
