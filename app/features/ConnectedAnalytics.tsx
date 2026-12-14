"use client";
import { useState, useEffect, useRef } from "react";
import { MetricLink, PageHeader, Table } from "../components/ui";
import {
  categories,
  dates,
  metricsSchema,
  projectReport,
  reportSchema,
  type Category,
  type Metrics,
  type Report,
} from "../lib/analytics";
import { reportCsv } from "../lib/reportCsv";
import type { Role } from "../lib/domain";

async function read(token: string, signal: AbortSignal, category?: Category) {
  const url =
    "/api/analytics" +
    (category ? "?category=" + encodeURIComponent(category) : "");
  const get = () =>
    fetch(url, {
      headers: { Authorization: "Bearer " + token },
      cache: "no-store",
      redirect: "error",
      signal,
    });
  let response = await get();
  if (response.status === 503 && !signal.aborted) response = await get();
  if (!response.ok) throw Error();
  return response.json();
}
export function DashboardMetrics({
  token,
  role,
}: {
  token: string;
  role: Role;
}) {
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [failed, setFailed] = useState(false);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    const ctrl = new AbortController();
    void read(token, ctrl.signal)
      .then((raw) => {
        const data = metricsSchema.parse(raw);
        if (!ctrl.signal.aborted) {
          setMetrics(data);
          setFailed(false);
        }
      })
      .catch(() => {
        if (!ctrl.signal.aborted) {
          setMetrics(null);
          setFailed(true);
        }
      });
    return () => ctrl.abort();
  }, [token, reload]);
  const school = role === "Coordinator";
  const links: [keyof Metrics, string, string][] = [
    [
      "students",
      school ? "Registered students" : "Assigned students",
      "students",
    ],
    ["active", "Active placements", "placements"],
    ["completed", "Completed placements", "placements"],
    ["rendered", "Rendered hours", "attendance"],
    ["approved", "Approved hours", "attendance"],
    ["remaining", "Remaining hours", "placements"],
    ["pending", "Reports awaiting review", "progress?view=reports"],
    ["evaluations", "Outstanding evaluations", "evaluations"],
    ["documents", "Pending documents", "requirements?view=submissions"],
    ["postings", "Active postings", "internships"],
    ["available", "Available postings", "internships"],
    [
      "applications",
      "Pending applications",
      school ? "reports?category=Applications" : "applications",
    ],
  ];
  return (
    <section aria-label="Placement summary" className="panel">
      <div className="page-actions">
        <h2>
          {role === "Student" ? "Internship progress" : "Internship overview"}
        </h2>
        <button
          className="secondary-action"
          disabled={!metrics && !failed}
          onClick={() => {
            setMetrics(null);
            setFailed(false);
            setReload((n) => n + 1);
          }}
        >
          Refresh totals
        </button>
      </div>
      {failed ? (
        <p role="alert">Totals unavailable. Refresh to try again.</p>
      ) : !metrics ? (
        <p>Loading totals...</p>
      ) : (
        <>
          <div className="metric-links metric-links--strip">
            {links.map(
              ([key, label, path]) =>
                metrics[key] !== undefined && (
                  <MetricLink
                    key={key}
                    label={label}
                    count={metrics[key]}
                    href={"/dashboard/" + path}
                  />
                ),
            )}
          </div>
          {metrics.postings !== undefined && (
            <p>
              Active includes postings with no remaining slots. Available also
              requires a current agreement, an open deadline and free slots.
            </p>
          )}
          {role === "Student" && <p>Hours reflect your active placement.</p>}
        </>
      )}
    </section>
  );
}

export function ConnectedReports({
  token,
  initial,
}: {
  token: string;
  initial: string | null;
}) {
  const [category, setCategory] = useState<Category>(
    categories.find((c) => c === initial) ?? "Students",
  );
  const [report, setReport] = useState<Report | null>(null);
  const [year, setYear] = useState(""),
    [company, setCompany] = useState(""),
    [status, setStatus] = useState("");
  const [error, setError] = useState(false),
    [busy, setBusy] = useState(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  function reset() {
    setYear("");
    setCompany("");
    setStatus("");
  }
  async function generate() {
    controller.current?.abort();
    const ctrl = new AbortController();
    controller.current = ctrl;
    setBusy(true);
    setError(false);
    setReport(null);
    try {
      const data = reportSchema.parse(await read(token, ctrl.signal, category));
      if (data.category !== category) throw Error();
      if (!ctrl.signal.aborted) {
        reset();
        setReport(data);
      }
    } catch {
      if (!ctrl.signal.aborted) setError(true);
    } finally {
      if (!ctrl.signal.aborted) setBusy(false);
    }
  }
  const view = report && projectReport(report, year, company, status);
  function download() {
    if (!view || !report) return;
    const url = URL.createObjectURL(
      new Blob([reportCsv(view)], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download =
      "intrack-" + report.category.toLowerCase().replaceAll(" ", "-") + ".csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <>
      <PageHeader
        title="Reports & Analytics"
        description="Generate a Supabase snapshot, then filter the rows to print or export. Regenerate to load newer records."
      />
      <section className="panel no-print report-builder">
        <div className="form-grid">
          <label className="field">
            Report category
            <select
              disabled={busy}
              value={category}
              onChange={(e) => {
                setCategory(e.target.value as Category);
                setReport(null);
                setError(false);
                reset();
              }}
            >
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <button className="primary-action" disabled={busy} onClick={generate}>
            {busy ? "Generating..." : "Generate Report"}
          </button>
        </div>
        {error && (
          <p role="alert">
            Report unavailable. Check access and try generating it again.
          </p>
        )}
        {view && (
          <>
            <div className="form-grid">
              <label className="field">
                Calendar year ({dates[category]})
                <select value={year} onChange={(e) => setYear(e.target.value)}>
                  <option value="">All years</option>
                  {view.years.map((y) => (
                    <option key={y}>{y}</option>
                  ))}
                </select>
              </label>
              {view.headers.includes("Company ID") && (
                <label className="field">
                  Company
                  <select
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                  >
                    <option value="">All companies</option>
                    {view.companies.map(([id, name]) => (
                      <option key={id} value={id}>
                        {name} (#{id})
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="field">
                Status
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  <option value="">All statuses</option>
                  {view.statuses.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="page-actions">
              <button className="secondary-action" onClick={reset}>
                Clear filters
              </button>
              <button
                className="secondary-action"
                onClick={() => window.print()}
                disabled={!view.rows.length}
              >
                Print
              </button>
              <button
                className="primary-action"
                onClick={download}
                disabled={!view.rows.length}
              >
                Export CSV
              </button>
            </div>
          </>
        )}
      </section>
      {view && report && (
        <section className="panel">
          <h2>{report.category}</h2>
          <p>
            Generated{" "}
            {new Date(report.generatedAt).toLocaleString("en-PH", {
              timeZone: "Asia/Manila",
            })}{" "}
            Manila time &middot; {view.rows.length} of {report.rows.length}{" "}
            records
          </p>
          {(year || company || status) && (
            <p>
              {[
                year && dates[category] + " year " + year,
                company && "Company #" + company,
                status,
              ]
                .filter(Boolean)
                .join(" / ")}
            </p>
          )}
          <dl className="stat-row">
            {Object.entries(view.totals).map(([name, total]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{total}</dd>
              </div>
            ))}
          </dl>
          {view.distribution.size > 0 && (
            <section aria-label="Status distribution">
              <h3>Status distribution</h3>
              {[...view.distribution].map(([label, n]) => (
                <p key={label}>
                  {label.replaceAll("_", " ")}{" "}
                  <meter
                    aria-label={label}
                    min={0}
                    max={view.rows.length}
                    value={n}
                  />{" "}
                  {n}
                </p>
              ))}
            </section>
          )}
          {report.category === "Evaluations" && (
            <p>
              Each placement has two evaluation obligations. Only submitted
              scores contribute to the mean.
            </p>
          )}
          <Table
            headers={view.headers}
            rows={view.rows}
            caption={report.category + " report"}
            empty="No matching records."
          />
        </section>
      )}
    </>
  );
}
