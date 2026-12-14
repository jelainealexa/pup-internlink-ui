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

  await page.route("**/api/coordinator/departments", (r) =>
    r.fulfill({
      json: [{ department_code: "SYN", department_name: "Test Department" }],
    }),
  );
  await page.route("**/api/coordinator/faculty", (r) =>
    r.fulfill({
      json: [
        {
          faculty_no: "SYN-F002",
          department_code: "SYN",
          is_coordinator: false,
          users: {
            first_name: "Test",
            last_name: "Adviser",
            account_status: "active",
            email: "faculty@example.test",
            user_role: "faculty",
          },
        },
      ],
    }),
  );
  await page.getByRole("link", { name: "Faculty Management" }).first().click();
  await page.getByRole("link", { name: "Test Adviser" }).click();
  await page.getByRole("link", { name: "Edit Faculty Account" }).click();
  await expect(page.getByLabel("Faculty number")).toHaveValue("SYN-F002");
  await expect(page.getByLabel("Department")).toHaveValue("SYN");
  await expect(page.getByLabel("Registered email")).toHaveValue(
    "faculty@example.test",
  );
  await page.getByRole("button", { name: "Validate faculty account" }).click();
  await expect(
    page.getByText(/Field and database checks passed/),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Save faculty changes" }),
  ).toHaveCount(0);
  await page.route("**/api/coordinator/faculty", (r) =>
    r.fulfill({
      headers: { "X-Faculty-Writes": "enabled" },
      json: [
        {
          faculty_no: "SYN-F002",
          department_code: "SYN",
          is_coordinator: false,
          users: {
            updated_at: "2026-12-12T00:00:00Z",
            first_name: "Test",
            last_name: "Adviser",
            account_status: "active",
            email: "faculty@example.test",
            user_role: "faculty",
          },
        },
      ],
    }),
  );
  const ids: string[] = [];
  await page.route("**/api/coordinator/faculty-write", (r) => {
    if (r.request().method() === "GET")
      return r.fulfill({
        json: [
          {
            program_code: "CS",
            year_level: 4,
            section: "A",
            adviser: null,
            students: 2,
            revision: "a".repeat(64),
          },
        ],
      });
    const { command, expected, requestId } = r.request().postDataJSON();
    expect(command.facultyNumber).toBe("SYN-F002");
    if (command.type === "faculty.save") {
      expect(expected.updatedAt).toBe("2026-12-12T00:00:00Z");
      expect(command.lastName).toBe("Edited");
      ids.push(requestId);
      return r.fulfill({ status: 409, json: { message: "Stale edit." } });
    }
    expect(command.type).toBe("faculty.assign-section");
    expect(command.section).toBe("A");
    return r.fulfill({ status: 409, json: { message: "Placement conflict." } });
  });
  await page.reload();
  await page.getByLabel("Last name").fill("Edited");
  for (let i = 0; i < 2; i++) {
    await page.getByRole("button", { name: "Save faculty changes" }).click();
    await expect(page.getByText("Stale edit.")).toBeVisible();
  }
  expect(ids).toHaveLength(2);
  expect(ids[0]).toBe(ids[1]);
  await expect(page.getByLabel("Last name")).toHaveValue("Edited");
  await page.getByRole("link", { name: "Cancel" }).click();
  await page.getByRole("link", { name: "Test Adviser" }).click();
  await page.getByLabel("Registered section").selectOption("0");
  await page.getByRole("button", { name: "Assign section" }).click();
  await expect(page.getByText("Placement conflict.")).toBeVisible();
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

  await page.getByLabel("Registered Email Address").fill("test@example.test");
  await page.getByRole("button", { name: "Send Password Reset Link" }).click();
  await expect(page.getByRole("status")).toContainText("check your email");
  await page.goto("/reset-password?code=invalid");
  await expect(page.getByRole("status")).toContainText("invalid or expired");
  await expect(page).toHaveURL(/\/reset-password$/);
  await expect(page.locator("input[name=password]")).toHaveCount(0);
});
test("reset link verifies the recovery session and requires matching passwords", async ({
  page,
}) => {
  const user = {
    id: "test",
    email: "test@example.test",
    app_metadata: {},
    user_metadata: {},
  };
  let updates = 0;
  await page.route("https://*.supabase.co/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/recover")) return route.fulfill({ json: {} });
    if (
      url.pathname.endsWith("/token") &&
      url.searchParams.get("grant_type") === "pkce"
    )
      return route.fulfill({
        json: {
          access_token: "recovery.token.test",
          refresh_token: "test",
          token_type: "bearer",
          user,
          expires_in: 3600,
        },
      });
    if (url.pathname.endsWith("/user")) {
      updates++;
      return route.fulfill({ json: user });
    }
    if (url.pathname.endsWith("/logout")) return route.fulfill({ status: 204 });
    return route.abort();
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Forgot password?" }).click();
  await page.getByLabel("Registered Email Address").fill(user.email);
  await page.getByRole("button", { name: "Send Password Reset Link" }).click();
  await expect(page.getByRole("status")).toContainText("check your email");
  await page.goto("/reset-password?code=fictional");
  await page.locator("input[name=password]").fill("Fictional1!");
  await page.locator("input[name=confirmation]").fill("Fictional2!");
  await page
    .getByRole("button", { name: "Reset Password", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("matching passwords");
  expect(updates).toBe(0);
  await page.locator("input[name=confirmation]").fill("Fictional1!");
  await page
    .getByRole("button", { name: "Reset Password", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("Password changed");
  expect(updates).toBe(1);
  expect(
    await page.evaluate(() => sessionStorage.getItem("intrack-portal-v1")),
  ).toBeNull();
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
test("Faculty Adviser sees assigned students and preserves a full student number on registration", async ({
  page,
}) => {
  await page.route("https://*.supabase.co/**", (r) =>
    r.fulfill({
      json: {
        user: { id: "faculty", email: "faculty@example.test" },
        access_token: "offline.token.test",
        refresh_token: "offline",
        expires_in: 3600,
        token_type: "bearer",
      },
    }),
  );
  await page.route("**/api/auth-check", (r) =>
    r.fulfill({ json: { role: "Faculty Adviser" } }),
  );
  await page.route("**/api/students*", (r) => {
    if (r.request().method() === "POST") {
      const body = r.request().postDataJSON();
      expect(body.input.studentNumber).toBe("2023-01957-MN-0");
      expect(body.input.program).toBe("CS");
      expect(body.input.contactNo).toBe("09123456789");
      expect(body.input.academicYear).toBeUndefined();
      return r.fulfill({
        json: { saved: true, temporary: "SimulatedTemporaryCode" },
      });
    }
    return r.fulfill({
      json: r.request().url().includes("view=programs")
        ? {
            programs: [
              { program_code: "CS", program_name: "Computer Science" },
            ],
            registration: true,
          }
        : [
            {
              student_no: "2023-01955-MN-0",
              first_name: "Mira",
              last_name: "Santos",
              email: "mira@example.test",
              year_level: 4,
              program_code: "CS",
              section: "A",
              adviser_id: "F1",
              account_status: "active",
              history: [
                {
                  id: 1,
                  company: "Hiraya",
                  title: "Design Intern",
                  status: "accepted",
                  date: "2026-12-01",
                  placement: 12,
                  stage: "completed",
                },
              ],
            },
            {
              student_no: "2023-01956-MN-0",
              first_name: "Test",
              last_name: "Learner",
              email: "learner@example.test",
              year_level: 4,
              program_code: "CS",
              section: "A",
              adviser_id: "F1",
              account_status: "pending",
            },
          ],
    });
  });
  await page.route("**/api/validate", (r) =>
    r.fulfill({
      json: {
        scope: "student-registration",
        saved: false,
        fieldsValid: true,
        mappingGaps: [],
      },
    }),
  );
  await page.goto("/");
  await page.getByLabel("Email address").fill("faculty@example.test");
  await page.locator("input[name=password]").fill("Fictional1!");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Placement status" })
    .selectOption("completed");
  await page.getByRole("combobox", { name: "Company" }).selectOption("Hiraya");
  await expect(page.getByRole("link", { name: "Test Learner" })).toHaveCount(0);
  await page.getByRole("link", { name: "Mira Santos" }).click();
  await expect(
    page.getByRole("heading", { name: "Application history" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "completed #12" }),
  ).toHaveAttribute("href", "/dashboard/placements/12");
  await page.goto("/dashboard/students");
  await page.getByRole("link", { name: "Test Learner" }).click();
  await expect(page.getByText("learner@example.test")).toBeVisible();
  await page.goto("/dashboard/students");
  await page.getByRole("link", { name: "Add / Pre-Register Student" }).click();
  for (const [name, value] of Object.entries({
    studentNumber: "2023-01957-MN-0",
    firstName: "Synthetic",
    lastName: "Example",
    email: "test@example.test",
    contactNo: "09123456789",
    yearLevel: "4",
    section: "A",
  }))
    await page.locator("input[name=" + name + "]").fill(value);
  await page.locator("select[name=program]").selectOption("CS");
  await page.getByRole("button", { name: "Validate student" }).click();
  await expect(page.getByText(/Checks passed. Nothing saved/)).toBeVisible();
  await page
    .getByRole("button", { name: "Register student", exact: true })
    .click();
  await expect(page.getByText("SimulatedTemporaryCode")).toBeVisible();
});
for (const role of ["Coordinator", "Company Supervisor"]) {
  test(
    role + " sees scoped company controls and the correct posting stage",
    async ({ page }) => {
      const school = role === "Coordinator";
      const version = "2026-12-13T08:00:00Z";
      await page.route("https://*.supabase.co/**", (r) =>
        r.fulfill({
          json: {
            user: { id: "test", email: "partner@example.test" },
            access_token: "offline.token.test",
            refresh_token: "offline",
            expires_in: 3600,
            token_type: "bearer",
          },
        }),
      );
      await page.route("**/api/auth-check", (r) =>
        r.fulfill({ json: { role } }),
      );
      await page.route("**/api/coordinator/requirements", (r) =>
        r.fulfill({ json: [] }),
      );
      await page.route("**/api/partners", (r) => {
        if (r.request().method() === "POST") {
          const { command, save } = r.request().postDataJSON();
          expect(save).toBe(false);
          expect(command).toMatchObject({
            type: "posting.approve",
            postingId: 9,
            companyId: 1,
            version,
          });
          return r.fulfill({ json: { saved: false, fieldsValid: true } });
        }
        return r.fulfill({
          json: {
            own: school ? null : 1,
            programs: [
              { program_code: "CS", program_name: "Computer Science" },
            ],
            writes: true,
            today: "2026-12-13",
            companies: [
              {
                company_id: 1,
                company_name: "Synthetic partner",
                address: "Manila",
                contact_email: "co@example.test",
                contact_no: null,
                is_active: true,
                moa_status: "Current",
                partnership_status: "Active",
                moa_start: "2026-01-01",
                moa_end: "2027-01-01",
              },
            ],
            staff: [],
            postings: [
              {
                opportunity_id: 9,
                company_id: 1,
                title: "Test opening",
                slots: 3,
                opp_status: school ? "pending_coordinator" : "pending_company",
                available_slots: 2,
                accepted_count: 1,
                reviewed_by: null,
                program_codes: ["CS"],
                application_deadline: "2027-01-01",
                supervisor_id: null,
                updated_at: version,
              },
            ],
          },
        });
      });
      await page.goto("/");
      await page.getByLabel("Email address").fill("partner@example.test");
      await page.locator("input[name=password]").fill("Fictional1!");
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      if (school) {
        await page
          .getByRole("link", { name: "Industry Partners", exact: true })
          .first()
          .click();
        await page.getByRole("link", { name: "Synthetic partner" }).click();
      }
      await expect(
        page.getByRole("heading", { name: "Synthetic partner" }),
      ).toBeVisible();
      await expect(page.getByLabel("MOA start")).toHaveCount(school ? 1 : 0);
      await page
        .getByRole("link", { name: "Add supervisor", exact: true })
        .click();
      await expect(
        page.locator("select[name=role] option[value=company]"),
      ).toHaveCount(school ? 1 : 0);
      await expect(
        page.locator("select[name=role] option[value=supervisor]"),
      ).toHaveCount(1);
      await page.goto("/dashboard/partners/1");
      await page.getByRole("link", { name: "Test opening" }).click();
      await expect(page.getByText(/2 of 3 slots available/)).toBeVisible();
      await expect(page.getByText(/Eligible programs - CS/)).toBeVisible();
      await page
        .getByRole("button", { name: "Validate approval", exact: true })
        .click();
      await expect(
        page.getByText("Checks passed. Nothing saved."),
      ).toBeVisible();
    },
  );
}

test("student records, gated applications and private requirement upload", async ({
  page,
}) => {
  const profile = {
    number: "2099-00001-MN-0",
    first: "Sample",
    last: "Student",
    program: "BSIT",
    year: 4,
    section: "A",
    contact: null,
    adviser: "Test Adviser",
    email: "student@example.test",
  };
  const user = {
    id: "test-id",
    email: profile.email,
    aud: "authenticated",
    role: "authenticated",
    app_metadata: {},
    user_metadata: {},
  };
  const version = "2026-12-01T12:00:00Z";
  const job = {
    id: 8,
    company: "Synthetic Partner",
    title: "Web internship",
    slots: 1,
    hours: 400,
    location: "Manila",
    mode: "hybrid",
    description: "Test opening",
    qualifications: null,
    skills: null,
    responsibilities: null,
    deadline: null,
    version,
  };
  let status: string | null = null,
    applied = false;
  await page.route("https://*.supabase.co/**", (r) =>
    new URL(r.request().url()).pathname === "/auth/v1/token"
      ? r.fulfill({
          json: {
            user,
            access_token: "offline.token.test",
            refresh_token: "offline",
            token_type: "bearer",
            expires_in: 3600,
          },
        })
      : r.abort(),
  );
  await page.route("**/api/auth-check", (r) =>
    r.fulfill({ json: { role: "Student" } }),
  );
  await page.route("**/api/student-dashboard", (r) => {
    const req = r.request();
    if (req.method() === "GET")
      return r.fulfill({
        json: {
          profile,
          requirements: [
            {
              id: 1,
              name: "Resume",
              description: null,
              mandatory: true,
              gate: true,
              phase: "before",
              date: null,
              remarks: null,
              status,
              version: status ? version : null,
            },
          ],
          opportunities: [job],
          applications: applied
            ? [
                {
                  id: 18,
                  posting: 8,
                  title: job.title,
                  company: job.company,
                  date: "2026-12-02",
                  status: "pending",
                  remarks: null,
                },
              ]
            : [],
        },
      });
    if (req.headers()["x-requirement"] === "1") {
      expect(req.headers()["idempotency-key"]).toBeTruthy();
      status = "pending";
    } else {
      expect(req.postDataJSON()).toEqual({
        id: 8,
        version,
        type: "apply",
        requestId: expect.any(String),
      });
      applied = true;
    }
    return r.fulfill({ json: { saved: true, id: 18 } });
  });
  await page.goto("/");
  await page.getByLabel("Email address").fill(profile.email);
  await page.locator("input[name=password]").fill("TestOnly123!");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome, Sample" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "View profile" }).click();
  await expect(page.getByText(profile.number, { exact: true })).toBeVisible();
  await page.goto("/dashboard/internships");
  await page.getByRole("link", { name: job.title }).click();
  const submit = page.getByRole("button", { name: "Submit application" });
  await expect(submit).toBeDisabled();
  await page.getByRole("link", { name: /document needs approval/ }).click();
  await page.getByLabel("Resume file").setInputFiles({
    name: "sample.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Synthetic document"),
  });
  await page.getByRole("button", { name: "Submit for review" }).click();
  await expect(page.getByText("Pending", { exact: true })).toBeVisible();
  await expect(page.locator("input[type=file]")).toHaveCount(0);
  status = "accepted";
  await page.goto("/dashboard/internships/8");
  await submit.click();
  await page.getByRole("link", { name: "View application" }).click();
  await expect(page.getByRole("heading", { name: "Pending" })).toBeVisible();
});

for (const faculty of [true, false]) {
  test(
    faculty
      ? "adviser rejects with a reason and reloads the decision"
      : "company keeps a stale decision draft until deliberate reload",
    async ({ page }) => {
      const role = faculty ? "Faculty Adviser" : "Company Supervisor";
      const path = faculty
        ? "/dashboard/requirements?view=submissions"
        : "/dashboard/applications";
      const user = {
        id: "test-id",
        email: "test@example.test",
        aud: "authenticated",
        role: "authenticated",
        app_metadata: {},
        user_metadata: {},
      };
      const row = {
        kind: faculty ? "requirement" : "application",
        id: 8,
        version: "a".repeat(64),
        student: "Sample Learner",
        number: faculty ? "2099-00001-MN-0" : null,
        program: "BSIT",
        title: faculty ? "Resume" : "Internship",
        context: faculty ? "before" : "Test Partner",
        submitted: "2026-12-10",
        status: "pending",
        remarks: "",
        decided: null,
      };
      await page.route("https://*.supabase.co/**", (r) =>
        new URL(r.request().url()).pathname === "/auth/v1/token"
          ? r.fulfill({
              json: {
                user,
                access_token: "offline.token.test",
                refresh_token: "offline",
                token_type: "bearer",
                expires_in: 3600,
              },
            })
          : r.abort(),
      );
      await page.route("**/api/auth-check", (r) =>
        r.fulfill({ json: { role } }),
      );
      let attempts = 0;
      await page.route("**/api/reviews", (r) => {
        if (r.request().method() === "GET")
          return r.fulfill({ json: { rows: [row], enabled: true } });
        attempts++;
        const data = r.request().postDataJSON();
        expect(data).toMatchObject({
          kind: row.kind,
          id: 8,
          version: row.version,
          decision: "rejected",
          reason: "Please revise",
        });
        if (!faculty)
          return r.fulfill({
            status: 409,
            json: { message: "Review changed. Reload." },
          });
        row.status = "rejected";
        row.remarks = data.reason;
        return r.fulfill({ json: { saved: true } });
      });
      await page.goto(path);
      await page.getByLabel("Email address").fill(user.email);
      await page.locator("input[name=password]").fill("TestOnly123!");
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await page.getByRole("link", { name: row.student }).click();
      await expect(
        page.getByRole("button", { name: "Download document" }),
      ).toHaveCount(faculty ? 1 : 0);
      await page
        .getByRole("combobox", { name: "Decision", exact: true })
        .selectOption("rejected");
      const save = page.getByRole("button", { name: "Save decision" });
      await save.click();
      await expect(
        page.getByText("Enter a reason for rejection."),
      ).toBeVisible();
      expect(attempts).toBe(0);
      const remarks = page.getByLabel(/Remarks/);
      await remarks.fill("Please revise");
      await save.click();
      if (faculty) {
        await expect(page.getByText("Decision saved.")).toBeVisible();
        await expect(page.getByText("Remarks: Please revise")).toBeVisible();
        await expect(save).toHaveCount(0);
      } else {
        await expect(page.getByText("Review changed. Reload.")).toBeVisible();
        await expect(remarks).toHaveValue("Please revise");
        page.once("dialog", (dialog) => dialog.accept());
        await page.getByRole("button", { name: "Reload" }).click();
        await expect(remarks).toHaveValue("");
      }
      expect(attempts).toBe(1);
    },
  );
}

test("coordinator placement captures assignment revision and preserves stale input", async ({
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
  const candidate = {
    id: 7,
    number: "2099-00001-MN-0",
    student: "Sample Student",
    program: "BSIT",
    title: "Test internship",
    company: "Test Partner",
    hours: 400,
    adviser: "Sample Adviser",
    supervisor: "Test Mentor",
    placement: null,
    blocker: null,
    version: "a".repeat(64),
  };
  await page.route("https://*.supabase.co/**", (r) =>
    new URL(r.request().url()).pathname === "/auth/v1/token"
      ? r.fulfill({
          json: {
            user,
            access_token: "offline.token.test",
            refresh_token: "offline",
            token_type: "bearer",
            expires_in: 3600,
          },
        })
      : r.abort(),
  );
  await page.route("**/api/auth-check", (r) =>
    r.fulfill({ json: { role: "Coordinator" } }),
  );
  const keys: string[] = [];
  await page.route("**/api/placements", (r) => {
    if (r.request().method() === "GET")
      return r.fulfill({
        json: {
          candidates: [candidate],
          enabled: true,
          coordinator: true,
          placements: [],
        },
      });
    const body = r.request().postDataJSON();
    expect(body).toEqual({
      type: "create",
      id: 7,
      version: "a".repeat(64),
      requestId: expect.any(String),
      hours: 420,
      start: "2027-01-05",
      end: "2027-04-30",
    });
    keys.push(body.requestId);
    return r.fulfill({
      status: 409,
      json: { message: "Placement changed. Reload." },
    });
  });
  await page.goto("/dashboard/applications");
  await page.getByLabel("Email address").fill(user.email);
  await page.locator("input[name=password]").fill("TestOnly123!");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("link", { name: "Create placement" }).click();
  await expect(page.getByText("Test Mentor", { exact: true })).toBeVisible();
  await page.getByLabel("Start date").fill("2027-01-05");
  await page.getByLabel("End date").fill("2027-01-01");
  const hours = page.getByRole("spinbutton", { name: "Required hours" });
  await expect(hours).toHaveValue("400");
  await hours.fill("420");
  await page.getByRole("checkbox", { name: /I reviewed/ }).check();
  const save = page.getByRole("button", { name: "Save placement" });
  await save.click();
  await expect(page.getByText(/end date cannot be before/)).toBeVisible();
  expect(keys).toHaveLength(0);
  await page.getByLabel("End date").fill("2027-04-30");
  await save.click();
  await expect(page.getByText("Placement changed. Reload.")).toBeVisible();
  await expect(hours).toHaveValue("420");
  await save.click();
  await expect.poll(() => keys.length).toBe(2);
  expect(keys[0]).toBe(keys[1]);
});

test("student time out uses the open shift revision and reloads server hours", async ({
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
  await page.route("https://*.supabase.co/**", (r) =>
    new URL(r.request().url()).pathname === "/auth/v1/token"
      ? r.fulfill({
          json: {
            user,
            access_token: "offline.token.test",
            refresh_token: "offline",
            token_type: "bearer",
            expires_in: 3600,
          },
        })
      : r.abort(),
  );
  await page.route("**/api/auth-check", (r) =>
    r.fulfill({ json: { role: "Student" } }),
  );
  const today = "2026-12-14",
    revision = "0e911c01-e79d-4fb8-85ff-04e391007577";
  const activity = "Checked synthetic time entries";
  const writes: unknown[] = [];
  await page.route("**/api/attendance", (r) => {
    if (r.request().method() === "POST") {
      writes.push(r.request().postDataJSON());
      return r.fulfill({ json: { saved: true } });
    }
    const clock =
      writes.length === 1 ? { date: today, start: "08:00", revision } : null;
    const records =
      writes.length === 2
        ? [
            {
              id: 8,
              placement: 7,
              date: today,
              start: "08:00",
              finish: "17:00",
              pause: 60,
              hours: 8,
              activity,
              status: "pending",
              remarks: null,
              reviewed: null,
              version: "a".repeat(64),
            },
          ]
        : [];
    return r.fulfill({
      json: {
        enabled: true,
        today,
        placements: [
          {
            id: 7,
            student: "Test Learner",
            title: "Test internship",
            company: "Test Partner",
            status: "active",
            start: "2026-12-01",
            end: "2027-01-20",
            hours: 400,
            approved: 0,
            rendered: records.length ? 8 : 0,
            remaining: 400,
            locked: false,
            clock,
          },
        ],
        records,
      },
    });
  });
  await page.goto("/dashboard/attendance");
  await page.getByLabel("Email address").fill(user.email);
  await page.locator("input[name=password]").fill("TestOnly123!");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("button", { name: "Time in now" }).click();
  const finish = page.locator("input[name=finish]:visible");
  await finish.fill("07:59");
  const submit = page.getByRole("button", { name: "Time out and submit" });
  await expect(submit).toBeDisabled();
  await finish.fill("17:00");
  await page.locator("input[name=pause]:visible").fill("60");
  await page.locator("textarea[name=activity]:visible").fill(activity);
  await submit.click();
  await expect(
    page.getByRole("heading", { name: today + " / 8 hours" }),
  ).toBeVisible();
  await expect(
    page.locator("article").getByText("Pending", { exact: true }),
  ).toBeVisible();
  expect(writes).toEqual([
    { placement: 7, type: "in", requestId: expect.any(String) },
    {
      placement: 7,
      type: "out",
      revision,
      finish: "17:00",
      pause: 60,
      activity,
      requestId: expect.any(String),
    },
  ]);
});

test("weekly report shows attendance totals and preserves a stale submission", async ({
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
  await page.route("https://*.supabase.co/**", (r) =>
    new URL(r.request().url()).pathname === "/auth/v1/token"
      ? r.fulfill({
          json: {
            user,
            access_token: "offline.token.test",
            refresh_token: "offline",
            token_type: "bearer",
            expires_in: 3600,
          },
        })
      : r.abort(),
  );
  await page.route("**/api/auth-check", (r) =>
    r.fulfill({ json: { role: "Student" } }),
  );

  const week = "2026-12-14",
    version = "a".repeat(64);
  const writes: unknown[] = [];
  await page.route("**/api/weekly", (r) => {
    if (r.request().method() === "POST") {
      writes.push(r.request().postDataJSON());
      return r.fulfill({
        status: 409,
        json: { message: "Attendance changed. Reload." },
      });
    }
    return r.fulfill({
      json: {
        enabled: true,
        today: "2026-12-15",
        weeks: [
          {
            placement: 7,
            week,
            start: week,
            end: "2026-12-15",
            version,
            id: null,
            tasks: null,
            status: null,
            remarks: null,
            hours: 15.25,
            student: "Test Learner",
            title: "Internship",
            company: "Partner",
            active: true,
            inDates: true,
            events: [],
            entries: [
              {
                id: 1,
                date: week,
                hours: 8,
                activity: "Testing",
                status: "approved",
              },
              {
                id: 2,
                date: "2026-12-15",
                hours: 7.25,
                activity: "Documentation",
                status: "pending",
              },
            ],
          },
        ],
      },
    });
  });
  await page.goto("/dashboard/progress/weekly/create");
  await page.getByLabel("Email address").fill(user.email);
  await page.locator("input[name=password]").fill("TestOnly123!");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByText("Current attendance / 15.25 hours"),
  ).toBeVisible();
  const draft = page.getByLabel("Weekly tasks and accomplishments");
  await draft.fill("Finished documentation");
  const button = page.getByRole("button", { name: "Submit weekly report" });
  await button.click();
  await expect(page.getByText("Attendance changed. Reload.")).toBeVisible();
  await expect(draft).toHaveValue("Finished documentation");
  await button.click();
  await expect.poll(() => writes.length).toBe(2);
  expect(writes[0]).toEqual({
    type: "submit",
    placement: 7,
    week,
    version,
    text: "Finished documentation",
    requestId: expect.any(String),
  });
  expect(writes[1]).toEqual(writes[0]);
});

test("faculty completion requires approved hours, both evaluations and every saved document", async ({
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
  await page.route("https://*.supabase.co/**", (r) =>
    new URL(r.request().url()).pathname === "/auth/v1/token"
      ? r.fulfill({
          json: {
            user,
            access_token: "offline.token.test",
            refresh_token: "offline",
            token_type: "bearer",
            expires_in: 3600,
          },
        })
      : r.abort(),
  );
  await page.route("**/api/auth-check", (r) =>
    r.fulfill({ json: { role: "Faculty Adviser" } }),
  );
  const placement = {
    id: 7,
    student: "Example Student",
    title: "Test internship",
    company: "Sample Partner",
    adviser: "Faculty Example",
    supervisor: "Intern Supervisor",
    status: "active",
    start: "2026-11-01",
    completed: null,
    required: 400,
    approved: 400,
    locked: false,
    pending: 0,
    open: false,
    captured: true,
    missing: 0,
    company_done: true,
    adviser_done: true,
    certificate: null,
    results: [],
    version: "a".repeat(64),
  };
  const placements = [
    placement,
    { ...placement, id: 8, locked: true, missing: 1 },
    { ...placement, id: 9, locked: true, company_done: false },
    { ...placement, id: 10, locked: true, pending: 1 },
    { ...placement, id: 11, locked: true, version: "b".repeat(64) },
  ];
  const writes: unknown[] = [];
  await page.route("**/api/completion", (r) => {
    if (r.request().method() === "POST") {
      writes.push(r.request().postDataJSON());
      return r.fulfill({
        status: 409,
        json: { message: "Placement changed. Reload." },
      });
    }
    return r.fulfill({
      json: { today: "2026-12-14", placements, enabled: true },
    });
  });
  await page.goto("/dashboard/evaluations?placement=7");
  await page.getByLabel("Email address").fill(user.email);
  await page.locator("input[name=password]").fill("TestOnly123!");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  const submit = page.getByRole("button", { name: "Confirm completion" });
  const select = page.getByRole("combobox", { name: "Placement", exact: true });
  for (const id of ["7", "8", "9", "10"]) {
    await select.selectOption(id);
    await expect(submit).toBeDisabled();
  }
  await select.selectOption("11");
  await expect(submit).toBeEnabled();
  page.once("dialog", (d) => d.accept());
  await submit.click();
  await expect(page.getByText("Placement changed. Reload.")).toBeVisible();
  expect(writes).toEqual([
    {
      placement: 11,
      version: "b".repeat(64),
      type: "complete",
      requestId: expect.any(String),
    },
  ]);
});

test("coordinator exports only the filtered evaluation rows and clears a failed refresh", async ({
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
  await page.route("https://*.supabase.co/**", (r) =>
    new URL(r.request().url()).pathname === "/auth/v1/token"
      ? r.fulfill({
          json: {
            user,
            access_token: "offline.token.test",
            refresh_token: "offline",
            token_type: "bearer",
            expires_in: 3600,
          },
        })
      : r.abort(),
  );
  await page.route("**/api/auth-check", (r) =>
    r.fulfill({ json: { role: "Coordinator" } }),
  );

  let reads = 0;
  await page.route("**/api/analytics?category=Evaluations", (r) => {
    if (reads++) return r.fulfill({ status: 503 });
    return r.fulfill({
      json: {
        category: "Evaluations",
        generatedAt: "2026-12-14T12:20:10+08:00",
        rows: [
          [
            1,
            "2099-00001-MN-0",
            "Sample Student",
            3,
            "Test Partner",
            "2026-09-01",
            "adviser",
            "submitted",
            92,
            "=1+1",
            "2026-12-01",
            "active",
          ],
          [
            2,
            "2099-00002-MN-0",
            "Other Student",
            4,
            "Another Partner",
            "2026-09-01",
            "company",
            "pending",
            null,
            null,
            null,
            "active",
          ],
        ],
      },
    });
  });
  await page.goto("/dashboard/reports");
  await page.getByLabel("Email address").fill(user.email);
  await page.locator("input[name=password]").fill("TestOnly123!");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByLabel("Report category").selectOption("Evaluations");
  const generate = page.getByRole("button", { name: "Generate Report" });
  await generate.click();
  await page
    .getByRole("combobox", { name: "Status", exact: true })
    .selectOption("submitted");
  await expect(page.getByText(/1 of 2 records/)).toBeVisible();
  await expect(page.getByRole("cell", { name: "Other Student" })).toHaveCount(
    0,
  );
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  const stream = await (await downloading).createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  const csv = Buffer.concat(chunks).toString("utf8");
  expect(csv).toContain("Sample Student");
  expect(csv).toContain("'=1+1");
  expect(csv).not.toContain("Other Student");
  await generate.click();
  await expect(page.getByText(/Report unavailable/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Export CSV" })).toHaveCount(0);
});

test("account preserves stale input and changes passwords through a separate verified session", async ({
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
  let proofs = 0,
    updates = 0,
    globalLogout = false;
  await page.route("https://*.supabase.co/**", (r) => {
    const u = new URL(r.request().url());
    if (u.pathname === "/auth/v1/token") {
      proofs++;
      return r.fulfill({
        json: {
          user,
          access_token: proofs === 1 ? "offline.token.test" : "new.token.test",
          refresh_token: "offline",
          token_type: "bearer",
          expires_in: 3600,
        },
      });
    }
    if (u.pathname === "/auth/v1/user" && r.request().method() === "PUT") {
      const body = r.request().postDataJSON();
      if (body.data) {
        expect(body.data.intrack_preferences).toEqual({
          large: true,
          compact: false,
          reduced: true,
          landing: "/dashboard/placements",
        });
        user.user_metadata = body.data;
        return r.fulfill({ json: user });
      }
      expect(r.request().headers().authorization).toBe("Bearer new.token.test");
      if (body.email) {
        expect(body.email).toBe("changed@example.test");
        return r.fulfill({ json: user });
      }
      expect(r.request().postDataJSON()).toMatchObject({
        current_password: "TestOnly123!",
        password: "Fresh123!",
      });
      updates++;
      return r.fulfill({ json: user });
    }
    if (u.pathname === "/auth/v1/logout") {
      if (u.searchParams.get("scope") === "global") globalLogout = true;
      return r.fulfill({ status: 204 });
    }
    return r.abort();
  });
  await page.route("**/api/auth-check", (r) =>
    r.fulfill({ json: { role: "Student" } }),
  );
  const writes: unknown[] = [];
  const data = {
    first: "Synthetic",
    last: "Learner",
    email: user.email,
    enabled: true,
    version: "a".repeat(64),
    preferences: {
      documents: true,
      progress: true,
      evaluations: true,
      partnerships: true,
      applications: true,
    },
    alerts: { documents: 1, progress: 0, evaluations: 1 },
    assignments: [],
  };
  await page.route("**/api/account", (r) => {
    if (r.request().method() === "GET") return r.fulfill({ json: data });
    writes.push(r.request().postDataJSON());
    return r.fulfill({ status: 409 });
  });
  await page.goto("/dashboard/settings");
  await page.getByLabel("Email address").fill(user.email);
  await page.locator("input[name=password]").fill("TestOnly123!");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByLabel("First name").fill("Test");
  await page.getByRole("checkbox", { name: "Returned documents" }).uncheck();
  await page.getByRole("button", { name: "Save account settings" }).click();
  await expect(page.getByText(/Your account changed/)).toBeVisible();
  await expect(page.getByLabel("First name")).toHaveValue("Test");
  expect(writes[0]).toEqual({
    first: "Test",
    last: "Learner",
    version: data.version,
    preferences: { ...data.preferences, documents: false },
    requestId: expect.any(String),
  });
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Reload", exact: true }).click();
  await expect(page.getByLabel("First name")).toHaveValue("Synthetic");
  await page.getByLabel("Start page").selectOption("/dashboard/placements");
  await page.getByLabel("Larger text").check();
  await page.getByLabel("Reduce motion").check();
  await page.getByRole("button", { name: "Save display preferences" }).click();
  await expect(page.getByText("Display preferences saved.")).toBeVisible();
  await expect(
    page.locator(".application.larger-text.reduced-motion"),
  ).toBeVisible();
  await page.locator("input[name=current]").fill("TestOnly123!");
  await page.locator("input[name=next]").fill("Fresh123!");
  await page.locator("input[name=confirmation]").fill("NotMatching1");
  const change = page.getByRole("button", {
    name: "Change password",
    exact: true,
  });
  await change.click();
  await expect(page.getByText(/Both new entries must match/)).toBeVisible();
  expect(proofs).toBe(1);
  await page.locator("input[name=confirmation]").fill("Fresh123!");
  await change.click();
  await expect(
    page.getByText("Password changed. Sign in again.", { exact: true }),
  ).toBeVisible();
  expect(proofs).toBe(2);
  expect(updates).toBe(1);
  expect(globalLogout).toBe(true);
  expect(
    await page.evaluate(() => sessionStorage.getItem("intrack-portal-v1")),
  ).toBeNull();
  await page.goto("/dashboard/settings");
  await page.getByLabel("Email address").fill(user.email);
  await page.locator("input[name=password]").fill("Fresh123!");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByLabel("Start page")).toHaveValue(
    "/dashboard/placements",
  );
  await page.getByLabel("New email address").fill("changed@example.test");
  await page.locator("input[name=emailPassword]").fill("Fresh123!");
  globalLogout = false;
  await page.getByRole("button", { name: "Request email change" }).click();
  await expect(page.getByText(/Email change requested/)).toBeVisible();
  expect(globalLogout).toBe(true);
});
