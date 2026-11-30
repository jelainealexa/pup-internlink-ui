"use client";
import { useState } from "react";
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
  const { account, db, prefs, mutate, service, refresh } = useData();
  const [resetOpen, setResetOpen] = useState(false);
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
        title="Settings"
        description="Preferences are personal to this synthetic account in this browser. Reminder counts are local dashboard indicators, not email or SMS notifications."
      />
      <div className="settings-layout">
        <nav
          className="record-links settings-nav"
          aria-label="Settings categories"
        >
          <a href="#account-information">Account</a>
          <a href="#workspace-preferences">Workspace</a>
          {account.role === "Coordinator" && (
            <a href="#demo-data">Demonstration data</a>
          )}
        </nav>
        <div className="settings-content">
          <section className="settings-account" id="account-information">
            <h2>Account information</h2>
            <Details
              items={[
                ["Name", account.name],
                ["Email", account.email],
                ["Role", account.role],
                ["Data mode", service.mode],
                ["Session", "Simulated, expires eight hours after sign in"],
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
                Successful changes revoke existing demonstration sessions. Sign
                in with the new password.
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
                The linked student email changes consistently. Existing
                demonstration sessions are revoked.
              </p>
            </SaveForm>
          </section>
          <section id="workspace-preferences">
            <h2>Workspace preferences</h2>
            <p>These preferences apply to your account in this browser.</p>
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
          {account.role === "Coordinator" && (
            <section className="reset-panel" id="demo-data">
              <h2>Reset synthetic data</h2>
              <p>
                This removes all synthetic records, attachments and preferences
                in this browser, restores the seed, and signs you out. No server
                or other browser is affected.
              </p>
              <button
                className="secondary-action"
                aria-expanded={resetOpen}
                onClick={() => setResetOpen(!resetOpen)}
              >
                {resetOpen ? "Cancel reset" : "Prepare demonstration reset"}
              </button>
              {resetOpen && (
                <SaveForm
                  destructive
                  submit="Permanently reset this browser's demo"
                  save={async (data) => {
                    await service.reset(text(data, "confirmation"));
                    await refresh();
                  }}
                >
                  <Field label="Type RESET DEMO" name="confirmation" />
                </SaveForm>
              )}
            </section>
          )}
        </div>
      </div>
    </>
  );
}
