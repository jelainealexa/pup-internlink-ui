import { test, expect } from "@playwright/test";
test("Supabase check stays separate from demo", async ({ page }) => {
  await page.goto("/auth-check");
  await expect(
    page.getByRole("heading", { name: "Supabase sign-in check" }),
  ).toBeVisible();
  await expect(page.getByLabel("Password")).toHaveValue("");
  await expect(
    page.getByRole("button", { name: "Check sign-in" }),
  ).toBeEnabled();
});
