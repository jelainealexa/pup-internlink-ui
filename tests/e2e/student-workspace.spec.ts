import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test("workspace atmosphere stays fixed and regular workspace omits developer controls", async ({
  page,
}) => {
  await login(page);
  await page.goto("/dashboard/progress");
  await expect(
    page.locator(".workspace-header").getByText("Demo", { exact: true }),
  ).toHaveCount(0);
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: 420 });
    await page.evaluate(() => window.scrollTo(0, 0));
    const atmosphere = page.locator(".workspace-atmosphere");
    await expect(atmosphere).toHaveCSS("position", "fixed");
    await expect(atmosphere).toHaveCSS(
      "background-repeat",
      /^no-repeat(?:,\s*no-repeat)*$/,
    );
    const before = await atmosphere.boundingBox();
    await page.evaluate(() =>
      window.scrollTo(0, document.documentElement.scrollHeight),
    );
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBeGreaterThan(0);
    expect(await atmosphere.boundingBox()).toEqual(before);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
  }
});

test("student workspace separates tasks and uses role-specific profile and report views", async ({
  page,
}) => {
  await login(page, "student@example.test");
  await expect(
    page.getByRole("heading", { name: "Your internship journey" }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Waiting on others" }),
  ).toContainText("Evaluations");
  await expect(
    page.getByRole("region", { name: "Your next steps" }),
  ).not.toContainText("Evaluations");
  await page.getByRole("link", { name: "My profile" }).click();
  await page
    .getByRole("navigation", { name: "Profile sections" })
    .getByRole("button", { name: "Records" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Evaluations", exact: true }),
  ).toBeVisible();
  await expect(page).toHaveURL(/section=records/);
  await page
    .getByRole("link", { name: "Progress reports", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "My progress reports" }),
  ).toBeVisible();
  await expect(page.getByLabel("Faculty adviser", { exact: true })).toHaveCount(
    0,
  );
  await expect(
    page.getByRole("columnheader", { name: "Review status" }),
  ).toBeVisible();
  await page
    .getByLabel("Report approval status", { exact: true })
    .selectOption("Pending");
  await page.getByRole("button", { name: "Reset filters" }).click();
  await expect(page).toHaveURL(/view=reports/);
  await expect(
    page.getByLabel("Report approval status", { exact: true }),
  ).toHaveValue("");
});
