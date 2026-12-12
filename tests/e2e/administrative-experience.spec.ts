import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test("partner and faculty profiles expose scoped work and report bars match the generated rows", async ({ page }) => {
  await login(page);
  await page.goto("/dashboard/partners/company-1");
  await expect(page.getByRole("region", { name: "Partnership overview" })).toBeVisible();
  await page.getByRole("navigation", { name: "Partner records" }).getByRole("link", { name: "Placements" }).click();
  await expect(page).toHaveURL(/#partner-placements$/);
  await page.goto("/dashboard/faculty");
  await page.getByRole("searchbox").fill("Robin Demo");
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await page.getByRole("link", { name: "Open faculty" }).click();
  await expect(page.getByRole("link", { name: "Assigned placements" })).toHaveAttribute("href", "/dashboard/placements?adviser=fac-1");
  await page.goto("/dashboard/reports");
  await page.getByLabel("Report category").selectOption("Applications");
  await page.getByRole("button", { name: "Generate Report" }).click();
  const bars = page.getByRole("region", { name: "Records by status" });
  await expect(bars).toBeVisible();
  const counts = await bars.locator("li strong").allTextContents();
  await expect(page.locator(".generated-report tbody tr"))
    .toHaveCount(counts.reduce((sum, count) => sum + Number(count), 0));
});
