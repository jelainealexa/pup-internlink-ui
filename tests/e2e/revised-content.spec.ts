import { expect, test } from "@playwright/test";
import { auditLogin, auditLogout } from "./audit-helpers";

test("revised interface renders the documented screens for all five demo roles", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const screens = {
    "student@example.test": [
      ["/dashboard/internships", "Program"],
      ["/dashboard/students/2024-0001", "Placement Status"],
      ["/dashboard/requirements", "Before Internship"],
      ["/dashboard/applications", "My Applications"],
      ["/dashboard/placements", "My Internship Placement"],
      ["/dashboard/attendance", "Daily Attendance"],
      ["/dashboard/progress?view=reports", "Supervisor remarks"],
      ["/dashboard/evaluations", "My Evaluations"],
      ["/dashboard/settings", "Edit Account Information"],
    ],
    "coordinator@example.test": [
      ["/dashboard", "Ongoing applications"],
      ["/dashboard/internships", "Opportunities"],
      ["/dashboard/partners", "Company Account Status"],
      ["/dashboard/faculty/fac-1", "Assign a Section"],
      ["/dashboard/applications", "Applications"],
      ["/dashboard/placements", "Placements"],
    ],
    "faculty@example.test": [
      ["/dashboard", "Pending requirement reviews"],
      ["/dashboard/students/create", "Student Number *"],
      ["/dashboard/students", "Status"],
      ["/dashboard/progress?view=reports", "Submitted Progress Reports"],
      ["/dashboard/placements/PL-001", "Placement Completion"],
      ["/dashboard/evaluations", "Student Evaluation"],
    ],
    "company@example.test": [
      ["/dashboard", "Total applications received"],
      ["/dashboard/partners/company-1", "MOA Status"],
      ["/dashboard/internships/create", "Accepted Program *"],
      ["/dashboard/partners/company-1#supervisors", "Company supervisors"],
    ],
    "supervisor@example.test": [
      ["/dashboard", "Total assigned interns"],
      ["/dashboard/partners/company-1/supervisors/supervisor-1", "Assigned"],
      ["/dashboard/students?interns=true", "Assigned Interns"],
      ["/dashboard/placements/PL-001", "Approve Hours Completion"],
      ["/dashboard/progress?view=reports", "Submitted Progress Reports"],
      ["/dashboard/evaluations", "Student Evaluation"],
    ],
  };
  for (const [email, routes] of Object.entries(screens)) {
    await auditLogin(page, email);
    for (const [route, label] of routes) {
      await page.goto(route);
      await expect(
        page.locator("#main-content"),
        `${email} ${route}`,
      ).toContainText(label);
    }
    await auditLogout(page);
  }
  expect(errors).toEqual([]);
});

test("coordinator saves an MOA PDF and the student opens it from a posting", async ({
  page,
}) => {
  await auditLogin(page);
  await page.goto("/dashboard/partners/company-1");
  await page
    .getByLabel("MOA PDF")
    .setInputFiles("tests/fixtures/audit-document.pdf");
  await page.getByRole("button", { name: "Save MOA PDF", exact: true }).click();
  await expect(
    page.getByRole("link", { name: "Download audit-document.pdf" }),
  ).toBeVisible();
  await auditLogout(page);
  await auditLogin(page, "student@example.test");
  await page.goto("/dashboard/internships/opp-1");
  await page.getByRole("link", { name: "View MOA", exact: true }).click();
  await expect(page).toHaveURL(/company-1#moa$/);
  await expect(
    page.getByRole("link", { name: "Download audit-document.pdf" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Save MOA PDF", exact: true }),
  ).toHaveCount(0);
});

for (const [mark, description] of [
  ["INC", "Incomplete"],
  ["W", "Withdrawn"],
  ["D", "Dropped"],
]) {
  test(`the Adviser can save and reload ${mark}`, async ({ page }) => {
    await auditLogin(page, "faculty@example.test");
    await page.goto("/dashboard/evaluations/eval-PL-001-faculty-1");
    const grade = page.getByLabel("Grade", { exact: false });
    await grade.selectOption({ label: `${mark} (${description})` });
    await page.getByLabel("Evaluation comments").fill("Synthetic review.");
    await page.getByRole("button", { name: "Submit Evaluation" }).click();
    const recordedGrade = page
      .locator("dt")
      .filter({ hasText: /^Grade$/ })
      .locator("..")
      .locator("dd");
    await expect(recordedGrade).toHaveText(mark);
    await page.reload();
    await expect(recordedGrade).toHaveText(mark);
  });
}

test("company profile and supervisor shortcut share one current page", async ({
  page,
}) => {
  await auditLogin(page, "company@example.test");
  await expect(
    page.getByRole("heading", { name: "Company Supervisor Dashboard" }),
  ).toBeVisible();
  const navigation = page.getByRole("navigation", { name: "Workspace modules" });
  await navigation.getByRole("link", { name: "My company" }).click();
  const active = navigation.locator(".sidebar-link-active");
  await expect(active).toHaveText("My company");
  await expect(active).toHaveAttribute("aria-current", "page");
  await navigation
    .getByRole("link", { name: "Intern Supervisor Management" })
    .click();
  await expect(page).toHaveURL(/#supervisors$/);
  await expect(
    page.getByRole("heading", { name: "Company supervisors" }),
  ).toBeInViewport();
  await expect(active).toHaveText("My company");
});
