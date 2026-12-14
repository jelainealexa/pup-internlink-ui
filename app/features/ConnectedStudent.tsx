"use client";
import { ConnectedAccount } from "./ConnectedAccount";
import { DashboardMetrics } from "./ConnectedAnalytics";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useRef } from "react";
import { Back, MetricLink, PageHeader, Table } from "../components/ui";
import {
  dashboard,
  maxUpload,
  type StudentDashboard,
} from "../lib/studentDashboard";

const home = "/dashboard",
  profile = home + "/students/me",
  requirements = home + "/requirements",
  jobs = home + "/internships",
  apps = home + "/applications";
const endpoint = "/api/student-dashboard";
const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
type Requirement = StudentDashboard["requirements"][number];
type Job = StudentDashboard["opportunities"][number];

export function ConnectedStudent({ token }: { token: string }) {
  const path = usePathname();
  const [data, setData] = useState<StudentDashboard | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const attempt = useRef<{
    id: string;
    target: Job | Requirement;
    file?: File;
  } | null>(null);
  const [program, setProgram] = useState("");
  const [phaseChoice, setPhase] = useState("before");
  const [location, setLocation] = useState(""),
    [mode, setMode] = useState(""),
    [hours, setHours] = useState("");
  async function viewFile(id: number) {
    setBusy(true);
    setNotice("");
    try {
      const res = await fetch(endpoint + "?document=" + id, {
        headers: { Authorization: "Bearer " + token },
        cache: "no-store",
        redirect: "error",
      });
      if (!res.ok) throw Error();
      const href = URL.createObjectURL(await res.blob());
      const link = document.createElement("a");
      link.href = href;
      link.download =
        res.headers
          .get("content-disposition")
          ?.match(/filename="([^"]+)"/)?.[1] ?? "document";
      link.click();
      setTimeout(() => URL.revokeObjectURL(href), 30000);
    } catch {
      setNotice("Could not open the document. Reload and try again.");
    } finally {
      setBusy(false);
    }
  }
  const [search, setSearch] = useState("");
  useEffect(() => {
    const ctrl = new AbortController();
    const read = () =>
      fetch(endpoint, {
        headers: { Authorization: "Bearer " + token },
        cache: "no-store",
        redirect: "error",
        signal: ctrl.signal,
      });
    read()
      .then((response) =>
        response.status === 503 && !ctrl.signal.aborted ? read() : response,
      )
      .then(async (r) => {
        if (r.status === 404) {
          if (!ctrl.signal.aborted)
            setError(
              "Your account is active, but no enrollment is linked. Contact your Faculty Adviser.",
            );
          return;
        }
        if (!r.ok) throw Error();
        const result = dashboard.parse(await r.json());
        if (!ctrl.signal.aborted) {
          setError("");
          setData(result);
        }
      })
      .catch(() => {
        if (!ctrl.signal.aborted) {
          setData(null);
          setError("Unable to load your student records. Please try again.");
        }
      });
    return () => ctrl.abort();
  }, [token, reload]);
  const refresh = () => {
    setData(null);
    setError("");
    setReload((x) => x + 1);
  };
  if (!data)
    return (
      <>
        <PageHeader title="Student dashboard" />
        {notice && <p role="status">{notice}</p>}
        {error ? (
          <section className="panel">
            <p role="alert">{error}</p>
            <button className="secondary-action" onClick={refresh}>
              Retry
            </button>
          </section>
        ) : (
          <p role="status">Loading your records...</p>
        )}
      </>
    );
  const { profile: s, applications, opportunities, requirements: docs } = data;
  const missing = docs.filter((d) => d.gate && d.status !== "accepted");
  const applied = (id: number) => applications.find((a) => a.posting === id);
  const open = opportunities.filter((o) => !applied(o.id));
  async function save(target: Job | Requirement, file?: File) {
    if (saving.current) return;
    if (file && (!file.size || file.size > maxUpload)) {
      setNotice("Choose a nonempty file up to 5 MB.");
      return;
    }
    if (
      !attempt.current ||
      attempt.current.target !== target ||
      attempt.current.file !== file
    )
      attempt.current = { target, file, id: crypto.randomUUID() };
    const requestId = attempt.current.id;
    saving.current = true;
    setBusy(true);
    setNotice("");
    try {
      const headers = new Headers({ Authorization: "Bearer " + token });
      if (file) {
        headers.set("Content-Type", file.type || "application/octet-stream");
        headers.set("X-Requirement", String(target.id));
        headers.set("Idempotency-Key", requestId);
        if (target.version) headers.set("X-Version", target.version);
      } else headers.set("Content-Type", "application/json");
      const r = await fetch(endpoint, {
        method: "POST",
        headers,
        redirect: "error",
        body:
          file ??
          JSON.stringify({
            type: "apply",
            id: target.id,
            version: target.version,
            requestId,
          }),
      });
      const body = await r.json();
      if (!r.ok || body.saved !== true) {
        setNotice(
          body.message || "Unable to confirm the save. Reload to check.",
        );
        return;
      }
      setNotice(
        file ? "Requirement submitted for review." : "Application submitted.",
      );
      refresh();
    } catch {
      setNotice("Unable to confirm the save. Reload to check your records.");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  const feedback = (
    <>
      {notice && (
        <p role="status" className="panel">
          {notice}
        </p>
      )}
    </>
  );
  const gate = missing.length ? (
    <p>
      <Link href={requirements + "?view=submissions"}>
        {missing.length} application{" "}
        {missing.length === 1 ? "document needs" : "documents need"} approval
      </Link>
    </p>
  ) : (
    <p>All application documents are approved.</p>
  );
  const unavailable = (
    <>
      <PageHeader title="Page unavailable" />
      <Back href={home}>My dashboard</Back>
    </>
  );
  if (path === home)
    return (
      <>
        <PageHeader
          title={"Welcome, " + s.first}
          description={
            s.program + " / Year " + s.year + " / Section " + s.section
          }
        >
          <Link className="secondary-action" href={profile}>
            View profile
          </Link>
        </PageHeader>
        <div className="metric-links metric-links--strip">
          <MetricLink
            href={requirements + "?view=submissions"}
            count={missing.length}
            label="Application documents awaiting approval"
          />
          <MetricLink
            href={jobs}
            count={open.length}
            label="Open opportunities"
          />
          <MetricLink
            href={apps}
            count={applications.length}
            label="My applications"
          />
        </div>
        <DashboardMetrics role="Student" token={token} />
        <ConnectedAccount mode="reminders" />
        <section className="panel">
          <h2>Application readiness</h2>
          {gate}
          {missing.length ? (
            <ul>
              {missing.map((d) => (
                <li key={d.id}>
                  {d.name} - {d.status ?? "not submitted"}
                </li>
              ))}
            </ul>
          ) : null}
          <Link
            className="primary-action"
            href={missing.length ? requirements + "?view=submissions" : jobs}
          >
            {missing.length ? "Review requirements" : "Find opportunities"}
          </Link>
        </section>
        <section className="panel">
          <h2>Faculty Adviser</h2>
          <p>{s.adviser ?? "No adviser assigned. Contact your coordinator."}</p>
        </section>
      </>
    );
  if (path === profile)
    return (
      <>
        <PageHeader
          title={s.first + " " + s.last}
          description="My student profile"
        />
        <DashboardMetrics role="Student" token={token} />
        <section className="panel">
          <h2>Academic information</h2>
          <p>
            {s.contact
              ? "Profile complete"
              : "Academic details on file. No mobile number recorded."}
          </p>
          <Link href="/dashboard/settings">Account settings</Link>
          <dl>
            {Object.entries({
              "Student number": s.number,
              Email: s.email,
              Mobile: s.contact,
              Program: s.program,
              "Year level": s.year,
              Section: s.section,
              "Faculty Adviser": s.adviser,
            }).map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v ?? "Not provided"}</dd>
              </div>
            ))}
          </dl>
        </section>
      </>
    );
  if (path === requirements)
    return (
      <>
        <PageHeader
          title="My requirements"
          description="TXT, PDF, PNG or JPEG up to 5 MB. Use practice files without personal information."
        >
          <button
            disabled={busy}
            onClick={refresh}
            className="secondary-action"
          >
            Reload
          </button>
        </PageHeader>
        {feedback}
        {gate}
        <div className="il-row">
          <strong>
            {docs.filter((d) => d.mandatory && d.status === "accepted").length}{" "}
            of {docs.filter((d) => d.mandatory).length} mandatory requirements
            approved
          </strong>
        </div>
        <div className="il-phases" role="group" aria-label="Internship phase">
          {["before", "during", "after"].map((phase) => (
            <button
              type="button"
              disabled={busy}
              className={
                phaseChoice === phase ? "primary-action" : "secondary-action"
              }
              aria-pressed={phaseChoice === phase}
              key={phase}
              onClick={() => setPhase(phase)}
            >
              {cap(phase)} internship
            </button>
          ))}
        </div>
        {["before", "during", "after"].map((phase) => (
          <section
            hidden={phaseChoice !== phase}
            className="panel il-documents"
            key={phase}
          >
            <h2>{cap(phase)} internship</h2>
            {docs
              .filter((d) => d.phase === phase)
              .map((d) => (
                <article key={d.id} className="functional-form">
                  <h3>{d.name}</h3>
                  <p>{d.description}</p>
                  <p>
                    {d.gate
                      ? "Required to apply"
                      : d.mandatory
                        ? "Mandatory"
                        : "Optional"}{" "}
                    /{" "}
                    <strong>
                      {d.status ? cap(d.status) : "Not submitted"}
                    </strong>
                    {d.date && " / " + d.date}
                  </p>
                  {d.remarks && <p>Adviser remarks: {d.remarks}</p>}
                  {d.status && (
                    <button
                      type="button"
                      disabled={busy}
                      className="secondary-action"
                      onClick={() => void viewFile(d.id)}
                    >
                      Download {d.name}
                    </button>
                  )}
                  {(!d.status || d.status === "rejected") && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const file =
                          e.currentTarget.querySelector("input")?.files?.[0];
                        if (file) void save(d, file);
                      }}
                    >
                      <label className="field">
                        {d.name} file
                        <input
                          type="file"
                          disabled={busy}
                          required
                          accept=".txt,.pdf,.png,.jpg,.jpeg"
                        />
                      </label>
                      <button disabled={busy} className="secondary-action">
                        {d.status ? "Resubmit" : "Submit for review"}
                      </button>
                    </form>
                  )}
                </article>
              ))}
          </section>
        ))}
      </>
    );
  if (path === jobs) {
    const list = open.filter(
      (o) =>
        (!program || !o.programs?.length || o.programs.includes(program)) &&
        (!location || location === o.location) &&
        (!mode || mode === o.mode) &&
        (!hours || hours === String(o.hours)) &&
        [o.title, o.location, o.company].some((v) =>
          v?.toLowerCase().includes(search.trim().toLowerCase()),
        ),
    );
    return (
      <>
        <PageHeader
          title="Find opportunities"
          description={"Open internships for " + s.program}
        />
        {gate}
        <div className="form-grid">
          <label className="field">
            Location
            <select
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            >
              <option value="">All locations</option>
              {[...new Set(open.map((o) => o.location))]
                .sort()
                .map((v) => v && <option key={v}>{v}</option>)}
            </select>
          </label>
          <label className="field">
            Accepted program
            <select
              value={program}
              onChange={(e) => setProgram(e.target.value)}
            >
              <option value="">All eligible programs</option>
              {[
                ...new Set(
                  open.flatMap((o) =>
                    o.programs?.length ? o.programs : [s.program],
                  ),
                ),
              ]
                .sort()
                .map((v) => (
                  <option key={v}>{v}</option>
                ))}
            </select>
          </label>
          <label className="field">
            Modality
            <select value={mode} onChange={(e) => setMode(e.target.value)}>
              <option value="">All modalities</option>
              {[...new Set(open.map((o) => o.mode))].map(
                (v) =>
                  v && (
                    <option key={v} value={v}>
                      {cap(v)}
                    </option>
                  ),
              )}
            </select>
          </label>
          <label className="field">
            Required hours
            <select value={hours} onChange={(e) => setHours(e.target.value)}>
              <option value="">All durations</option>
              {[...new Set(open.flatMap((o) => (o.hours ? [o.hours] : [])))]
                .sort((a, b) => a - b)
                .map((v) => (
                  <option key={v}>{v}</option>
                ))}
            </select>
          </label>
          <label className="field">
            Search opportunities
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
        </div>
        <Table
          headers={[
            "Internship",
            "Company",
            "Location",
            "Modality",
            "Hours",
            "Slots",
            "Deadline",
          ]}
          rows={list.map((o) => [
            <Link key={o.id} href={jobs + "/" + o.id}>
              {o.title}
            </Link>,
            o.company,
            o.location ?? "To be confirmed",
            o.mode ? cap(o.mode) : "Not specified",
            o.hours ?? "Not specified",
            o.slots,
            o.deadline ?? "Open",
          ])}
          empty={
            search || mode || location || hours || program
              ? "No matching opportunities."
              : "No new openings for your program."
          }
        />
      </>
    );
  }
  if (path.startsWith(jobs + "/")) {
    const o = opportunities.find((o) => path === jobs + "/" + o.id);
    if (!o) return unavailable;
    const app = applied(o.id);
    return (
      <>
        <Back href={jobs}>Find opportunities</Back>
        <PageHeader title={o.title} description={o.company} />
        {feedback}
        <section className="panel">
          <p>
            {[
              o.location,
              o.mode,
              o.hours && o.hours + " hours",
              o.slots + " slots available",
            ]
              .filter(Boolean)
              .join(" / ")}
          </p>
          {o.address && (
            <details>
              <summary>Company profile and agreement</summary>
              <p>
                {o.company} &middot; {o.address}
              </p>
              <p>Active MOA through {o.agreementEnd}</p>
            </details>
          )}
          <p>
            Accepted programs &middot;{" "}
            {o.programs?.join(", ") || "All eligible programs"}
          </p>
          {o.deadline && <p>Apply by {o.deadline}</p>}
          {Object.entries({
            Description: o.description,
            Qualifications: o.qualifications,
            Skills: o.skills,
            Responsibilities: o.responsibilities,
          }).map(
            ([k, v]) =>
              v && (
                <div key={k}>
                  <h2>{k}</h2>
                  <p>{v}</p>
                </div>
              ),
          )}
          {app ? (
            <Link href={apps + "/" + app.id}>View application</Link>
          ) : (
            <>
              {gate}
              <button
                className="primary-action"
                disabled={busy || !!missing.length}
                onClick={() => save(o)}
              >
                {busy ? "Submitting..." : "Submit application"}
              </button>
            </>
          )}
        </section>
      </>
    );
  }
  if (path === apps)
    return (
      <>
        <PageHeader title="My applications" />
        <Table
          headers={["Internship", "Company", "Date applied", "Status"]}
          rows={applications.map((a) => [
            <Link key={a.id} href={apps + "/" + a.id}>
              {a.title}
            </Link>,
            a.company,
            a.date,
            cap(a.status),
          ])}
          empty="No applications submitted yet."
        />
        <Link className="secondary-action" href={jobs}>
          Find opportunities
        </Link>
      </>
    );
  const a = applications.find((a) => path === apps + "/" + a.id);
  return a ? (
    <>
      <Back href={apps}>My applications</Back>
      <PageHeader title={a.title} description={a.company} />
      <section className="panel">
        <h2>{cap(a.status)}</h2>
        <p>Applied on {a.date}</p>
        {a.remarks && <p>{a.remarks}</p>}
      </section>
    </>
  ) : (
    unavailable
  );
}
