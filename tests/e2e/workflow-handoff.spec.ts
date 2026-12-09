import { expect, test } from "@playwright/test";
import { login, logout } from "./helpers";

test("pending report explains the handoff and exposes the decision only to its assigned supervisor", async ({
  page,
}) => {
  const report = "/dashboard/progress/reports/PR-002";
  await login(page, "student@example.test");
  await page.goto(report);
  const handoff = page.getByRole("complementary", {
    name: "Report awaiting review",
  });
  await expect(handoff).toContainText("Assigned Intern Supervisor");
  await expect(
    page.getByRole("button", { name: "Approve Report" }),
  ).toHaveCount(0);
  await logout(page);
  await login(page, "supervisor@example.test");
  await page.getByRole("link", { name: "Review report", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(report + "$"));
  await expect(
    handoff.getByRole("link", { name: "Open review form" }),
  ).toHaveAttribute("href", "#report-decision");
  await expect(
    page.getByRole("button", { name: "Approve Report" }),
  ).toBeVisible();
});
