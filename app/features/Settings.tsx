"use client";
import { PasswordField } from "./AccountAccess";
import {
  Details,
  Field,
  PageHeader,
  SaveForm,
  options,
  text,
} from "../components/ui";
import { useData } from "./shared";

export function Settings() {
  const { account, db, prefs, mutate } = useData();
  const student = db.students.find((record) => record.accountId === account.id);
  const years = [
    ...new Set([
      prefs.academicYear,
      "2026-2027",
      "2025-2026",
      ...db.students.map((s) => s.academicYear),
      ...db.companies.map((c) => c.academicYear),
    ]),
  ];
  const toggles = [
    [
      "requirementAlerts",
      "Requirement alerts",
      "Show pending/rejected document counts on your dashboard.",
    ],
    [
      "evaluationAlerts",
      "Evaluation alerts",
      "Show pending evaluation counts on your dashboard.",
    ],
    [
      "progressAlerts",
      "Progress alerts",
      "Show pending report review counts on your dashboard.",
    ],
    [
      "partnershipAlerts",
      "Partnership expiration alerts",
      "Show expiring partner counts on the coordinator dashboard.",
    ],
    [
      "largerText",
      "Larger interface text",
      "Increase supporting text and control sizes throughout the workspace.",
    ],
    [
      "reduceMotion",
      "Reduced motion",
      "Disable interface transitions and animated movement.",
    ],
  ] as const;
  return (
    <>
      <PageHeader
        title="Account Settings"
        description="Manage your account and choose which reminders appear on your dashboard."
      />
      <div className="settings-layout">
        <nav
          className="record-links settings-nav"
          aria-label="Settings categories"
        >
          <a href="#account-information">Account</a>
          <a href="#workspace-preferences">Workspace</a>
        </nav>
        <div className="settings-content">
          <section className="settings-account" id="account-information">
            <h2>Account information</h2>
            <Details
              items={[
                ["Name", account.name],
                ["Email", account.email],
                ["Role", account.role],
              ]}
            />
          </section>
          <section className="settings-credentials">
            <h2>Change Password</h2>
            <SaveForm
              revision={db.revision}
              submit="Change Password"
              save={async (data, revision) => {
                if (data.get("newPassword") !== data.get("confirmPassword"))
                  throw new Error("Password confirmation does not match.");
                await mutate(
                  {
                    type: "account.credentials",
                    currentPassword: String(data.get("currentPassword") ?? ""),
                    newPassword: String(data.get("newPassword") ?? ""),
                  },
                  undefined,
                  revision,
                );
              }}
            >
              <PasswordField label="Current password" name="currentPassword" />
              <PasswordField
                label="New password"
                name="newPassword"
                newCredential
              />
              <PasswordField
                label="Confirm new password"
                name="confirmPassword"
                newCredential
              />
              <p>
                Successful changes revoke existing sessions. Sign in with the
                new password.
              </p>
            </SaveForm>
          </section>
          <section className="settings-credentials">
            <h2>Update Email Address</h2>
            <SaveForm
              revision={db.revision}
              submit="Update Email Address"
              save={async (data, revision) => {
                await mutate(
                  {
                    type: "account.credentials",
                    currentPassword: String(data.get("currentPassword") ?? ""),
                    email: text(data, "email"),
                  },
                  undefined,
                  revision,
                );
              }}
            >
              <Field
                label="New email address"
                name="email"
                type="email"
                value={account.email}
              />
              <PasswordField
                label="Current password for email change"
                name="currentPassword"
              />
              <p>
                The linked student email changes consistently. Existing sessions
                are revoked.
              </p>
            </SaveForm>
          </section>
          <section className="settings-profile">
            <h2>Edit Account Information</h2>
            <SaveForm
              revision={db.revision}
              submit="Save Account Information"
              success="Account information saved."
              save={async (data, revision) => {
                await mutate(
                  {
                    type: "account.profile",
                    firstName: text(data, "firstName"),
                    lastName: student ? text(data, "lastName") : undefined,
                  },
                  undefined,
                  revision,
                );
              }}
            >
              <Field
                label={student ? "First name" : "Name"}
                name="firstName"
                value={student?.firstName ?? account.name}
              />
              {student && (
                <Field
                  label="Last name"
                  name="lastName"
                  value={student.lastName}
                />
              )}
            </SaveForm>
          </section>
          <section id="workspace-preferences">
            <h2>Workspace preferences</h2>
            <p>These preferences apply to your account.</p>
            <SaveForm
              revision={db.revision}
              submit="Save Preferences"
              success="Preferences saved and applied throughout this browser workspace."
              save={async (data, revision) => {
                await mutate(
                  {
                    type: "preferences.save",
                    input: {
                      academicYear: text(data, "academicYear"),
                      landingPage: text(data, "landingPage"),
                      density: text(data, "density") as
                        "Comfortable" | "Compact",
                      requirementAlerts: data.has("requirementAlerts"),
                      evaluationAlerts: data.has("evaluationAlerts"),
                      progressAlerts: data.has("progressAlerts"),
                      partnershipAlerts: data.has("partnershipAlerts"),
                      largerText: data.has("largerText"),
                      reduceMotion: data.has("reduceMotion"),
                    },
                  },
                  undefined,
                  revision,
                );
              }}
            >
              <fieldset className="report-fields">
                <legend>Academic scope and landing page</legend>
                <div className="form-grid">
                  <Field
                    label="Academic year preference"
                    name="academicYear"
                    value={prefs.academicYear}
                    options={options(years)}
                    hint="Changes the default year shown in directories, dashboard summaries and reports."
                  />
                  <Field
                    label="Default landing page"
                    name="landingPage"
                    value={prefs.landingPage}
                    options={
                      account.role === "Coordinator"
                        ? [
                            { value: "/dashboard", label: "Overview" },
                            { value: "/dashboard/students", label: "Students" },
                            {
                              value: "/dashboard/applications",
                              label: "Applications",
                            },
                            {
                              value: "/dashboard/progress",
                              label: "Progress Monitoring",
                            },
                          ]
                        : [{ value: "/dashboard", label: "My dashboard" }]
                    }
                  />
                </div>
              </fieldset>
              <fieldset className="report-fields">
                <legend>Display and accessibility</legend>
                <Field
                  label="Table density"
                  name="density"
                  value={prefs.density}
                  options={options(["Comfortable", "Compact"])}
                />
                {(["largerText", "reduceMotion"] as const).map((key) => {
                  const [, label, description] = toggles.find(
                    ([name]) => name === key,
                  )!;
                  return (
                    <div className="preference-row" key={key}>
                      <div>
                        <label htmlFor={`pref-${key}`}>{label}</label>
                        <p id={`pref-${key}-hint`}>{description}</p>
                      </div>
                      <input
                        id={`pref-${key}`}
                        aria-describedby={`pref-${key}-hint`}
                        type="checkbox"
                        name={key}
                        defaultChecked={prefs[key]}
                      />
                    </div>
                  );
                })}
              </fieldset>
              <fieldset className="report-fields">
                <legend>Dashboard reminders</legend>
                {toggles
                  .filter(
                    ([key]) =>
                      key !== "largerText" &&
                      key !== "reduceMotion" &&
                      (["Coordinator", "Company Supervisor"].includes(
                        account.role,
                      ) ||
                        key !== "partnershipAlerts") &&
                      (!["Company Supervisor", "Intern Supervisor"].includes(
                        account.role,
                      ) ||
                        key !== "requirementAlerts"),
                  )
                  .map(([key, label, description]) => (
                    <div className="preference-row" key={key}>
                      <div>
                        <label htmlFor={`pref-${key}`}>{label}</label>
                        <p>{description}</p>
                      </div>
                      <input
                        id={`pref-${key}`}
                        type="checkbox"
                        name={key}
                        defaultChecked={prefs[key]}
                      />
                    </div>
                  ))}
              </fieldset>
            </SaveForm>
          </section>
        </div>
      </div>
    </>
  );
}
