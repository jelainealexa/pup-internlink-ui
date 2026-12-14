import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test("student hub carries the active placement into attendance and progress", async ({ page }) => {
  await login(page, "student@example.test");
  await page.goto("/dashboard/students/2024-0001");
  const progress = page.getByRole("region", { name: "Placement progress" });
  await expect(progress).toBeVisible();
  await expect(progress.getByRole("link", { name: "View placement progress" }))
    .toHaveAttribute("href", "/dashboard/progress/PL-001");
  await page.getByRole("navigation", { name: "Student records" })
    .getByRole("link", { name: "Attendance" }).click();
  await expect(page).toHaveURL(/attendance\?placement=PL-001$/);
  await expect(page.getByRole("region", { name: "Attendance totals" })).toBeVisible();
  await page.getByRole("link", { name: "Record Daily Attendance" }).click();
  await expect(page.getByRole("link", { name: "Daily attendance", exact: true }).last())
    .toHaveAttribute("href", "/dashboard/attendance?placement=PL-001");
});

test("completed placement retains labeled status and hour totals", async ({ page }) => {
  await login(page);
  await page.goto("/dashboard/placements/PL-002");
  const summary = page.getByRole("region", { name: "Placement progress" });
  const value = (label: RegExp) => summary.locator("dt").filter({ hasText: label }).locator("..").locator("dd");
  await expect(value(/^Status$/)).toHaveText("Completed");
  await expect(value(/^Rendered hours$/)).toHaveText(/^\d+(\.\d+)?$/);
  await expect(value(/^Approved \/ Required hours$/)).toHaveText(/\/ 16$/);
});
