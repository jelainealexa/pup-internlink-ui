import { test, expect } from "@playwright/test";
test.skip(
  process.env.NEXT_PUBLIC_DATA_MODE !== "supabase-auth",
  "Requires the isolated Supabase portal build",
);
test("unified sign-in, session restore, requirement check and sign-out", async ({
  page,
}) => {
  const user = {
    id: "test-id",
    email: "test@example.test",
    aud: "authenticated",
    role: "authenticated",
    app_metadata: {},
    user_metadata: {},
  };
  await page.route("https://*.supabase.co/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/auth/v1/token")
      return route.fulfill({
        json: {
          user,
          access_token: "offline.token.test",
          refresh_token: "offline",
          token_type: "bearer",
          expires_in: 3600,
        },
      });
    if (url.pathname === "/auth/v1/logout")
      return route.fulfill({ status: 204 });
    return route.abort();
  });
  await page.route("**/api/auth-check", (route) =>
    route.fulfill({ json: { role: "Coordinator" } }),
  );
  await page.route("**/api/coordinator/requirements", (route) =>
    route.fulfill({
      json: [
        {
          requirement_id: 1,
          requirement_name: "Test document",
          req_description: "Example instructions",
          phase: "before",
          is_mandatory: true,
          required_to_apply: true,
        },
      ],
    }),
  );
  await page.route("**/api/validate", (route) =>
    route.fulfill({
      json: { fieldsValid: true, saved: false, mappingGaps: [] },
    }),
  );
  await page.goto("/");
  await expect(page.locator("select")).toHaveCount(0);
  await page.getByLabel("Email address").fill(user.email);
  await page.locator("input[name=password]").fill("Fictional1!");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(
    page.getByText("OJT Coordinator", { exact: true }).first(),
  ).toBeVisible();
  await page.getByRole("link", { name: "View requirements" }).click();
  await expect(page).toHaveURL(/\/dashboard\/requirements$/);
  await expect(page.getByText("Test document")).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Requirements", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Edit requirement" }).click();
  await expect(page.getByLabel("Requirement name")).toHaveValue(
    "Test document",
  );
  await expect(page.getByLabel("Description")).toHaveValue(
    "Example instructions",
  );
  await page.getByRole("link", { name: "Cancel" }).click();
  await page.getByRole("link", { name: /Add Requirement/i }).click();
  await page.getByLabel("Requirement name").fill("Cover letter");
  await page.getByLabel("Description").fill("Synthetic example");
  await page.getByRole("button", { name: "Validate requirement" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Nothing saved" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(
    page.getByRole("button", { name: "Sign in", exact: true }),
  ).toBeEnabled();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Sign in", exact: true }),
  ).toBeEnabled();
});
test("login omits invitation and preserves recovery and student activation", async ({
  page,
}) => {
  await page.route("https://*.supabase.co/**", (route) =>
    route.request().url().includes("/recover")
      ? route.fulfill({ json: {} })
      : route.fulfill({ status: 400, json: { msg: "expired" } }),
  );
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Accept invitation" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Activate your account" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Forgot password?" }).click();
  await page.getByLabel("Email address").fill("test@example.test");
  await page.getByRole("button", { name: "Send recovery code" }).click();
  await expect(page.getByLabel("Email code")).toBeVisible();

  await page.getByLabel("Email address").fill("test@example.test");
  await page.getByLabel("Email code").fill("123456");
  await page.locator("input[name=password]").fill("Fictional1!");
  await page.locator("input[name=confirmation]").fill("Fictional1!");
  await page.getByRole("button", { name: "Set password" }).click();
  await expect(page.getByRole("status")).toContainText("invalid or expired");
});
test("valid login cannot open a denied profile or a demo dashboard", async ({
  page,
}) => {
  await page.route("https://*.supabase.co/**", (route) =>
    route.request().url().includes("/token")
      ? route.fulfill({
          json: {
            user: { id: "denied", email: "denied@example.test" },
            access_token: "denied.token.test",
            refresh_token: "offline",
            expires_in: 3600,
            token_type: "bearer",
          },
        })
      : route.fulfill({ status: 204 }),
  );
  await page.route("**/api/auth-check", (route) =>
    route.fulfill({ status: 403 }),
  );
  await page.goto("/");
  await page.getByLabel("Email address").fill("denied@example.test");
  await page.locator("input[name=password]").fill("Fictional1!");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Access denied");
  await expect(page.getByRole("heading", { name: "Coordinator" })).toHaveCount(
    0,
  );
  await expect
    .poll(() =>
      page.evaluate(() => sessionStorage.getItem("intrack-portal-v1")),
    )
    .toBeNull();
});
test("student activation checks identity, password and corrections before submitting", async ({
  page,
}) => {
  const steps: string[] = [];
  await page.route("**/api/student-activation", (route) => {
    const data = route.request().postDataJSON();
    steps.push(data.type);
    if (data.type === "account.verify-activation")
      return route.fulfill({ json: { verified: true } });
    expect(data.studentNumber).toBe("2023-01957-MN-0");
    expect(data.firstName).toBe("Mira");
    return route.fulfill({ json: { activated: true } });
  });
  await page.goto("/");
  await page.getByRole("link", { name: "Activate your account" }).click();
  await expect(page).toHaveURL(/\/activate$/);
  await page.getByLabel("Student Number").fill("2023-01957-MN-0");
  await page.getByLabel("Email Address").fill("test@example.test");
  await page.locator('[name="defaultPassword"]').fill("Temporary1!");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.locator('[name="password"]').fill("NewTestPass9");
  await page.locator('[name="confirmPassword"]').fill("Mismatch9");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.locator("form").getByRole("alert")).toContainText(
    "does not match",
  );
  await page.locator('[name="confirmPassword"]').fill("NewTestPass9");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(
    page.getByRole("heading", { name: "Update Information" }),
  ).toBeVisible();
  await page.getByLabel("First name").fill("Mira");
  expect(steps).toEqual(["account.verify-activation"]);
  await page
    .getByRole("button", { name: "Activate Account", exact: true })
    .click();
  await expect(page.getByText(/Account activated/)).toBeVisible();
  expect(steps).toEqual(["account.verify-activation", "account.activate"]);
});
