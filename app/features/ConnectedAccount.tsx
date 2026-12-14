"use client";
import { useContext, useEffect, useState, useRef, type FormEvent } from "react";
import Link from "next/link";
import {
  accountData,
  settingsCommand,
  type AccountData,
  type AlertKey,
} from "../lib/accountData";
import { PageHeader, Table } from "../components/ui";
import { PortalSession, startPages } from "./SupabasePortal";
import { PasswordField } from "./AccountAccess";
import { passwordPolicy } from "../lib/updates";
const endpoint = "/api/account";
type Mode = "settings" | "reminders" | "assignments";
export function ConnectedAccount({ mode }: { mode: Mode }) {
  const session = useContext(PortalSession)!;
  const { token, role } = session;
  const [data, setData] = useState<(AccountData & { enabled: boolean }) | null>(
    null,
  );
  const [load, setLoad] = useState(0),
    [error, setError] = useState(false),
    [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(""),
    [passwordNotice, setPasswordNotice] = useState("");
  const [displayNotice, setDisplayNotice] = useState(""),
    [emailNotice, setEmailNotice] = useState("");
  const [dirty, setDirty] = useState(false);
  const request = useRef({ key: "", id: "" });
  useEffect(() => {
    const ctrl = new AbortController();
    const read = () =>
      fetch(endpoint, {
        headers: { Authorization: "Bearer " + token },
        signal: ctrl.signal,
        cache: "no-store",
        redirect: "error",
      });
    void read()
      .then((r) => (r.status === 503 && !ctrl.signal.aborted ? read() : r))
      .then(async (r) => {
        if (!r.ok) throw Error();
        const { enabled, ...raw } = await r.json();
        const parsed = accountData.parse(raw);
        if (!ctrl.signal.aborted) {
          setError(false);
          setData((previous) =>
            mode === "settings" && previous
              ? previous
              : { ...parsed, enabled: enabled === true },
          );
        }
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setError(true);
      });
    return () => ctrl.abort();
  }, [load, token, mode]);
  function reload() {
    if (dirty && !window.confirm("Discard unsaved account edits?")) return;
    setNotice("");
    setDirty(false);
    setError(false);
    setData(null);
    setLoad((n) => n + 1);
  }
  const retry = (
    <button className="secondary-action" disabled={busy} onClick={reload}>
      {mode === "reminders" ? "Refresh reminders" : "Reload"}
    </button>
  );
  if (!data)
    return (
      <section className="panel">
        {error ? (
          <>
            <p role="alert">Account data unavailable.</p>
            {retry}
          </>
        ) : (
          <p>Loading {mode}...</p>
        )}
      </section>
    );
  const school = role === "Coordinator",
    student = role === "Student";
  const labels: Record<AlertKey, [string, string]> = {
    documents: [
      student ? "Returned documents" : "Documents awaiting review",
      school
        ? "/dashboard/students"
        : "/dashboard/requirements?view=submissions",
    ],
    progress: [
      student ? "Returned daily and weekly reports" : "Reports awaiting review",
      "/dashboard/progress?view=reports",
    ],
    evaluations: ["Pending evaluations", "/dashboard/evaluations"],
    partnerships: ["Agreements ending within 30 days", "/dashboard/partners"],
    applications: [
      school
        ? "Accepted applications awaiting placement"
        : "Applications awaiting review",
      "/dashboard/applications",
    ],
  };
  const keys = Object.keys(data.alerts) as AlertKey[];
  const visible = keys.filter((k) => data.preferences[k] && data.alerts[k]);
  if (mode === "reminders")
    return (
      <section className="panel" aria-label="Dashboard reminders">
        <h2>Reminders</h2>
        {error ? (
          <p role="alert">Reminders could not be refreshed.</p>
        ) : visible.length ? (
          <ul>
            {visible.map((k) => (
              <li key={k}>
                <Link href={labels[k][1]}>
                  {labels[k][0]} ({data.alerts[k]})
                </Link>
                {k === "progress" && (
                  <>
                    {" "}
                    &middot;{" "}
                    <Link href="/dashboard/progress/weekly/create">
                      Weekly reports
                    </Link>
                  </>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p>No reminders for your current preferences.</p>
        )}
        <Link href="/dashboard/settings">Manage reminders</Link> {retry}
      </section>
    );
  if (mode === "assignments")
    return (
      <>
        <PageHeader
          title="Assigned Opportunities"
          description="Postings assigned to your Intern Supervisor account"
        >
          {retry}
        </PageHeader>
        <Table
          headers={[
            "Title",
            "Company",
            "Stage",
            "Available slots",
            "Deadline",
            "Accepting applications",
          ]}
          rows={data.assignments.map((a) => [
            a.title,
            a.company,
            a.status.replaceAll("_", " "),
            a.slots,
            a.deadline ?? "None",
            a.available ? "Yes" : "No",
          ])}
          empty="No assigned postings."
        />
        <Link href="/dashboard/students?interns=true">My Interns</Link>
      </>
    );
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!data || busy) return;
    const fields = new FormData(e.currentTarget);
    const preferences = { ...data.preferences };
    for (const key of keys) preferences[key] = fields.has(key);
    const command = {
      first: String(fields.get("first")).trim(),
      last: String(fields.get("last")).trim(),
      preferences,
      version: data.version,
    };
    const key = JSON.stringify(command);
    if (key !== request.current.key)
      request.current = { key, id: crypto.randomUUID() };
    const parsed = settingsCommand.safeParse({
      ...command,
      requestId: request.current.id,
    });
    if (!parsed.success) {
      setNotice("Enter a first and last name of up to 100 characters each.");
      return;
    }
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(parsed.data),
        redirect: "error",
      });
      if (response.status === 409) {
        setNotice("Your account changed. Copy edits and reload before saving.");
        return;
      }
      if (!response.ok || (await response.json()).saved !== true) throw Error();
      setDirty(false);
      setNotice("Account and reminders saved.");
      request.current = { key: "", id: "" };
      setData(null);
      setLoad((n) => n + 1);
    } catch {
      setNotice("Save unconfirmed. Retry unchanged or reload to check.");
    } finally {
      setBusy(false);
    }
  }
  async function password(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const fields = new FormData(form);
    const current = String(fields.get("current")),
      next = String(fields.get("next")),
      confirm = String(fields.get("confirmation"));
    try {
      passwordPolicy(next, confirm);
      if (next === current) throw Error();
    } catch {
      setPasswordNotice(
        "Choose a different password of 8 to 128 characters with a letter and a number. Both new entries must match.",
      );
      return;
    }
    if (dirty) {
      setPasswordNotice(
        "Save your account edits or reload before changing your password.",
      );
      return;
    }
    setBusy(true);
    setPasswordNotice("");
    try {
      await session.changePassword(current, next, confirm);
    } catch {
      setPasswordNotice(
        "Password change unconfirmed. Check your current password and connection. Use Forgot password if needed.",
      );
    } finally {
      form.reset();
      setBusy(false);
    }
  }
  return (
    <>
      <PageHeader
        title="Account settings"
        description={role + " / " + data.email}
      >
        {retry}
      </PageHeader>
      {error && <p role="alert">Refresh failed. Reload before saving.</p>}
      <form
        className="panel functional-form"
        onChange={() => setDirty(true)}
        onSubmit={save}
        key={data.version}
      >
        <h2>Account information</h2>
        <p>
          Your role and access permissions are managed by the school or company.
        </p>
        <fieldset
          className="form-grid"
          disabled={busy || !data.enabled || error}
        >
          <label className="field">
            First name
            <input
              name="first"
              required
              maxLength={100}
              defaultValue={data.first}
            />
          </label>
          <label className="field">
            Last name
            <input
              name="last"
              required
              maxLength={100}
              defaultValue={data.last}
            />
          </label>
        </fieldset>
        <fieldset
          className="report-fields"
          disabled={busy || !data.enabled || error}
        >
          <legend>Dashboard reminders</legend>
          {keys.map((k) => (
            <label key={k} className="preference-row">
              {labels[k][0]}
              <input
                type="checkbox"
                name={k}
                defaultChecked={data.preferences[k]}
              />
            </label>
          ))}
        </fieldset>
        {data.enabled ? (
          <button disabled={busy || error} className="primary-action">
            Save account settings
          </button>
        ) : (
          <p>Profile editing is disabled.</p>
        )}
        {notice && <p role="status">{notice}</p>}
      </form>
      <form
        className="panel functional-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const fields = new FormData(e.currentTarget);
          setBusy(true);
          setDisplayNotice("");
          try {
            await session.saveDisplay({
              landing: String(fields.get("landing")),
              compact: fields.has("compact"),
              large: fields.has("large"),
              reduced: fields.has("reduced"),
            });
            setDisplayNotice("Display preferences saved.");
          } catch {
            setDisplayNotice(
              "Could not confirm your display preferences. Please retry.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <h2>Display preferences</h2>
        <fieldset className="report-fields" disabled={busy || error}>
          <label className="field">
            Start page
            <select name="landing" defaultValue={session.display.landing}>
              {Object.entries(startPages).map(([path, title]) => (
                <option key={path} value={path}>
                  {title}
                </option>
              ))}
            </select>
          </label>
          <label className="preference-row">
            Compact tables
            <input
              type="checkbox"
              name="compact"
              defaultChecked={session.display.compact}
            />
          </label>
          <label className="preference-row">
            Larger text
            <input
              type="checkbox"
              name="large"
              defaultChecked={session.display.large}
            />
          </label>
          <label className="preference-row">
            Reduce motion
            <input
              type="checkbox"
              name="reduced"
              defaultChecked={session.display.reduced}
            />
          </label>
        </fieldset>
        <button className="primary-action" disabled={busy || error}>
          Save display preferences
        </button>
        {displayNotice && <p role="status">{displayNotice}</p>}
      </form>
      <form
        className="panel functional-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          if (dirty) {
            setEmailNotice(
              "Save your account settings or reload before changing your email.",
            );
            return;
          }
          const form = e.currentTarget,
            fields = new FormData(form);
          setBusy(true);
          setEmailNotice("");
          try {
            await session.changeEmail(
              String(fields.get("emailPassword")),
              String(fields.get("newEmail")).trim().toLowerCase(),
            );
          } catch {
            setEmailNotice(
              "Email change unconfirmed. Check your password, new address and connection.",
            );
          } finally {
            form.reset();
            setBusy(false);
          }
        }}
      >
        <h2>Change email</h2>
        <p>
          Submitting signs you out. You may need to confirm both email
          addresses. Demo addresses ending in @example.test cannot receive
          confirmation emails.
        </p>
        <fieldset className="form-grid" disabled={busy || error}>
          <label className="field">
            New email address
            <input name="newEmail" type="email" required maxLength={150} />
          </label>
          <PasswordField
            name="emailPassword"
            label="Password for email change"
          />
        </fieldset>
        <button className="primary-action" disabled={busy || error}>
          Request email change
        </button>
        {emailNotice && <p role="alert">{emailNotice}</p>}
      </form>
      <form className="panel functional-form" onSubmit={password}>
        <h2>Change password</h2>
        <p>
          Use 8 to 128 characters with a letter and a number. Changing your
          password signs you out.
        </p>
        <fieldset disabled={busy} className="form-grid">
          <PasswordField name="current" label="Current password" />
          <PasswordField name="next" label="New password" newCredential />
          <PasswordField
            name="confirmation"
            label="Confirm new password"
            newCredential
          />
        </fieldset>
        <button className="primary-action" disabled={busy}>
          Change password
        </button>
        {passwordNotice && <p role="alert">{passwordNotice}</p>}
      </form>
    </>
  );
}
