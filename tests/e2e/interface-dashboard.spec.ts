import { test, expect } from "@playwright/test";
import {
  auditLogin,
  auditLogout,
  auditSnapshot,
  auditDay,
} from "./audit-helpers";

test("student journey reflects ongoing, completed, accepted, and pending records", async ({ page }) => {
  test.setTimeout(180000);
  for (const [email, stage] of [
    ["student@example.test", "Internship"],
    ["student2@example.test", "Completion"],
    ["student4@example.test", "Placement"],
    ["student5@example.test", "Application"],
  ]) {
    await auditLogin(page, email);
    const journey = page.getByRole("region", { name: "Your internship journey" });
    await expect(journey.locator('[aria-current="step"]')).toContainText(stage);
    if (stage === "Internship") {
      await expect(journey.getByRole("progressbar", { name: "Approved internship hours" })).toBeVisible();
      await expect(journey.getByRole("link", { name: "Open attendance" })).toHaveAttribute("href", "/dashboard/attendance?placement=PL-001");
    }
    await auditLogout(page);
  }
});

test("updated portal metrics derive from company and assignment records, and phase tabs support keyboard", async ({
  page,
}) => {
  await auditLogin(page);
  const db = await auditSnapshot(page);
  const year =
    String(new Date().getUTCFullYear()) +
    "-" +
    String(new Date().getUTCFullYear() + 1);
  const company = (p: (typeof db.placements)[number]) =>
    db.opportunities.find(
      (o) =>
        o.id ===
        db.applications.find((a) => a.id === p.applicationId)!.opportunityId,
    )!.companyId;
  const metric = async (label: string, total: number) => {
    const a = page.locator(".metric-links a").filter({
      hasText: new RegExp(label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$"),
    });
    await expect(a).toHaveCount(1);
    await expect(a.locator("strong")).toHaveText(String(total));
    return a;
  };
  const eligible = (id: string) => {
    const c = db.companies.find((c) => c.id === id)!;
    return c.approved && c.moaStart <= auditDay() && c.moaEnd >= auditDay();
  };
  await metric(
    "Active companies",
    db.companies.filter((c) => c.academicYear === year && eligible(c.id))
      .length,
  );
  await metric(
    "Expired MOAs",
    db.companies.filter(
      (c) =>
        c.academicYear === year &&
        c.approved &&
        c.moaStart <= auditDay() &&
        c.moaEnd < auditDay(),
    ).length,
  );
  await page.goto("/dashboard/faculty/fac-1/edit");
  await page.locator("[name=name]").fill("Revised Synthetic Adviser");
  await page.getByRole("button", { name: "Save Faculty", exact: true }).click();
  await expect(page.locator("h1")).toHaveText("Revised Synthetic Adviser");
  await auditLogout(page);
  await auditLogin(page, "company@example.test");
  const opps = db.opportunities.filter(
      (o) => o.companyId === "company-1" && o.academicYear === year,
    ),
    ps = db.placements.filter(
      (p) => company(p) === "company-1" && p.academicYear === year,
    );
  const allocated = (id: string) =>
    db.placements.filter(
      (p) =>
        p.status !== "Terminated" &&
        db.applications.find((a) => a.id === p.applicationId)!.opportunityId ===
          id,
    ).length;
  await metric("Total internship opportunities", opps.length);
  await metric(
    "Pending internship posting approvals",
    opps.filter((o) => o.status.startsWith("Pending Approval")).length,
  );
  await metric(
    "Approved internship postings",
    opps.filter((o) => o.status === "Approved").length,
  );
  await metric(
    "Active internship postings",
    opps.filter((o) => o.status === "Active" && allocated(o.id) < o.capacity)
      .length,
  );
  await metric(
    "Total available internship slots",
    opps
      .filter(
        (o) =>
          o.status === "Active" &&
          eligible(o.companyId) &&
          o.supervisorIds?.some((id) => {
            const s = db.supervisors.find((s) => s.id === id)!;
            return db.accounts.find((a) => a.id === s.accountId)!.active;
          }),
      )
      .reduce((n, o) => n + Math.max(0, o.capacity - allocated(o.id)), 0),
  );
  await metric(
    "Total Intern Supervisors",
    db.supervisors.filter(
      (s) =>
        s.companyId === "company-1" &&
        db.accounts.find((a) => a.id === s.accountId)!.role ===
          "Intern Supervisor",
    ).length,
  );
  await metric(
    "Total current interns",
    ps.filter((p) => p.status === "Ongoing").length,
  );
  await metric(
    "Total assigned internship opportunities",
    opps.filter((o) => o.supervisorIds?.length).length,
  );
  const companyApps = db.applications.filter(
    (a) =>
      a.academicYear === year && opps.some((o) => o.id === a.opportunityId),
  );
  const countFor = (label: string) =>
    page
      .locator("dt")
      .getByText(label, { exact: true })
      .locator("..")
      .locator("dd");
  await expect(countFor("Total applications received")).toHaveText(
    String(companyApps.length),
  );
  for (const status of ["Pending", "Accepted", "Rejected"])
    await expect(countFor(status + " applications")).toHaveText(
      String(companyApps.filter((a) => a.status === status).length),
    );
  await (await metric("Total internship opportunities", opps.length)).click();
  await expect(page.locator("tbody tr")).toHaveCount(opps.length);
  await page.goto("/dashboard/faculty");
  await expect(
    page.getByRole("heading", { name: "Access denied", exact: true }),
  ).toBeVisible();
  await auditLogout(page);
  await auditLogin(page, "faculty@example.test");
  const students = db.students.filter(
    (s) => s.adviserId === "fac-1" && s.academicYear === year,
  );
  const facultyPs = db.placements.filter(
    (p) => p.adviserId === "fac-1" && p.academicYear === year,
  );
  await metric("Total assigned students", students.length);
  await metric(
    "Active internship placements",
    facultyPs.filter((p) => p.status === "Ongoing").length,
  );
  await metric(
    "Completed internship placements",
    facultyPs.filter((p) => p.status === "Completed").length,
  );
  await (await metric("Total assigned students", students.length)).click();
  await expect(page.locator("tbody tr")).toHaveCount(students.length);
  await page.goto("/dashboard/faculty/create");
  await expect(
    page.getByRole("heading", { name: "Access denied", exact: true }),
  ).toBeVisible();
  await auditLogout(page);
  await auditLogin(page, "supervisor@example.test");
  await metric(
    "Total assigned interns",
    ps.filter((p) => p.supervisorId === "supervisor-1").length,
  );
  await expect(
    page.getByText("Total applications received", { exact: true }),
  ).toHaveCount(0);
  await page.goto(
    "/dashboard/partners/company-1/supervisors/supervisor-1/edit",
  );
  await page.locator("[name=phone]").fill("000-555-0177");
  await page
    .getByRole("button", { name: "Save supervisor", exact: true })
    .click();
  await expect(page.locator("dl")).toContainText("000-555-0177");
  await page.reload();
  await expect(page.locator("dl")).toContainText("000-555-0177");
  await auditLogout(page);
  await auditLogin(page, "student@example.test");
  await page.goto("/dashboard/requirements");
  const before = page.getByRole("tab", {
    name: "Before Internship",
    exact: true,
  });
  await before.focus();
  await page.keyboard.press("ArrowRight");
  await expect(
    page.getByRole("tab", { name: "During Internship", exact: true }),
  ).toBeFocused();
  await expect(page).toHaveURL(/phase=During/);
  await page.keyboard.press("ArrowRight");
  await expect(
    page.getByRole("tab", { name: "After Internship", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await page.reload();
  await expect(
    page.getByRole("tab", { name: "After Internship", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
});
