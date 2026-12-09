import { expect, test } from "@playwright/test";
import { createSeed } from "../../app/lib/seed";
import { password } from "./helpers";

test("compact demo account rows retain every seeded account and fill without submitting", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const panel = page.locator(".demo-accounts");
  await panel.getByText("Demo accounts", { exact: true }).click();
  const { accounts } = await createSeed();
  const rows = panel.locator(".demo-account");
  await expect(rows).toHaveCount(accounts.length);
  await expect(panel.locator("code")).toHaveText([password]);
  await expect(panel.getByRole("button", { name: /copy/i })).toHaveCount(0);
  const heights = await rows.evaluateAll((items) =>
    items.map((row) => row.getBoundingClientRect().height),
  );
  for (const height of heights) {
    expect(height).toBeGreaterThanOrEqual(36);
    expect(height).toBeLessThanOrEqual(40);
  }
  for (const { email } of accounts) {
    await panel
      .getByRole("button", { name: `Use account ${email}`, exact: true })
      .click();
    await expect(page.getByLabel("Email address")).toHaveValue(email);
    await expect(page.getByLabel("Password *", { exact: true })).toHaveValue(
      password,
    );
    await expect(page).toHaveURL(/\/$/);
  }
  await page.setViewportSize({ width: 320, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  await expect(rows.last().getByRole("button")).toBeVisible();
});

test("sign-in feedback keeps the card stable", async ({ page }) => {
  await page.goto("/");
  await page.getByText("Demo accounts", { exact: true }).click();
  const account = "student@example.test";
  await page.getByRole("button", { name: `Use account ${account}` }).click();
  const email = page.getByLabel("Email address");
  const secret = page.getByLabel("Password *", { exact: true });
  await expect(email).toHaveValue(account);
  await expect(secret).toHaveValue(password);
  await expect(page).toHaveURL(/\/$/);
  await page.getByText("Demo accounts", { exact: true }).click();

  const card = page.getByRole("region", { name: "Sign in" });
  const button = page.getByRole("button", { name: "Sign in", exact: true });
  await secret.fill("IncorrectPassword1");
  await expect(button).toBeEnabled();
  await page.evaluate(() => {
    const digest = crypto.subtle.digest.bind(crypto.subtle);
    crypto.subtle.digest = async (...args) => {
      crypto.subtle.digest = digest;
      await new Promise((resolve) => {
        document.documentElement.dataset.waitingForSignIn = "true";
        document.addEventListener(
          "release-sign-in",
          () => {
            delete document.documentElement.dataset.waitingForSignIn;
            resolve(undefined);
          },
          { once: true },
        );
      });
      return digest(...args);
    };
  });
  const initialCard = await card.boundingBox();
  const initialButton = await button.boundingBox();
  await button.click();
  const pending = page.getByRole("button", {
    name: "Signing in...",
    exact: true,
  });
  await expect(pending).toBeDisabled();
  expect(await pending.boundingBox()).toEqual(initialButton);
  expect(await card.boundingBox()).toEqual(initialCard);
  await page.locator("html[data-waiting-for-sign-in]").waitFor();
  await page.evaluate(() =>
    document.dispatchEvent(new Event("release-sign-in")),
  );
  const error = page
    .getByRole("alert")
    .filter({ hasText: "Invalid email or password" });
  await expect(error).toBeFocused();
  expect(await card.boundingBox()).toEqual(initialCard);

  await secret.fill(password);
  await button.click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText("Changes saved.", { exact: true })).toHaveCount(
    0,
  );
});
