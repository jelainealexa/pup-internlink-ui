"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { PageHeader, Status } from "../components/ui";
import { weeklyData, type WeeklyData } from "../lib/weeklyData";
import type { Role } from "../lib/domain";
const endpoint = "/api/weekly";
export function ConnectedWeekly({
  token,
  role,
}: {
  token: string;
  role: Role;
}) {
  const [data, setData] = useState<(WeeklyData & { enabled: boolean }) | null>(
    null,
  );
  const [error, setError] = useState(false);
  const [notice, setNotice] = useState("");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const [filter, setFilter] = useState("");
  const sending = useRef(false);
  const receipt = useRef({ key: "", id: "" });
  const student = role === "Student",
    supervisor = role === "Intern Supervisor";
  useEffect(() => {
    const ctrl = new AbortController();
    const read = () =>
      fetch(endpoint, {
        headers: { Authorization: "Bearer " + token },
        cache: "no-store",
        redirect: "error",
        signal: ctrl.signal,
      });
    void read()
      .then((r) => (r.status === 503 && !ctrl.signal.aborted ? read() : r))
      .then(async (r) => {
        if (!r.ok) throw Error();
        const raw = await r.json();
        const result = weeklyData.parse(raw);
        if (!ctrl.signal.aborted) {
          setData(
            (prev) => prev ?? { ...result, enabled: raw.enabled === true },
          );
          setError(false);
        }
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setError(true);
      });
    return () => ctrl.abort();
  }, [token, reload]);
  function discard() {
    return !dirty || window.confirm("Discard your unsaved changes?");
  }
  function refresh(message: string) {
    setDirty(false);
    setNotice(message);
    setError(false);
    setData(null);
    setReload((n) => n + 1);
  }
  async function save(command: object) {
    if (sending.current) return;
    const key = JSON.stringify(command);
    if (receipt.current.key !== key)
      receipt.current = { key, id: crypto.randomUUID() };
    sending.current = true;
    setBusy(true);
    setNotice("");
    try {
      const r = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify({ ...command, requestId: receipt.current.id }),
        redirect: "error",
      });
      const result = await r.json();
      if (!r.ok || result.saved !== true) {
        setNotice(result.message || "Unable to confirm the save.");
        return;
      }
      receipt.current = { key: "", id: "" };
      refresh("Weekly report updated.");
    } catch {
      setNotice(
        "Unable to confirm the save. Retry unchanged or reload to check.",
      );
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  const header = (
    <PageHeader
      title="Weekly progress reports"
      description="Monday to Sunday, Manila time. Only daily attendance contributes to placement hours."
    >
      <Link href="/dashboard/attendance" className="secondary-action">
        Daily attendance
      </Link>
      <button
        className="secondary-action"
        disabled={busy}
        onClick={() => {
          if (discard()) refresh("");
        }}
      >
        Reload
      </button>
    </PageHeader>
  );
  const feedback = notice ? (
    <p role="status" className="panel">
      {notice}
    </p>
  ) : null;
  if (!data)
    return (
      <>
        {header}
        {feedback}
        {error ? (
          <p role="alert">Could not load weekly reports. Reload to retry.</p>
        ) : (
          <p>Loading weekly reports...</p>
        )}
      </>
    );
  const key = (r: WeeklyData["weeks"][number]) => r.placement + "/" + r.week;
  const w = data.weeks.find((r) => key(r) === filter) ?? data.weeks[0];
  if (!w)
    return (
      <>
        {header}
        {feedback}
        <p className="panel">
          {student
            ? "Log attendance for an active placement to start a weekly report."
            : "No weekly reports have been submitted for your placements."}
        </p>
      </>
    );
  const action = student ? "submit" : supervisor ? "review" : "remark";
  const canWrite =
    data.enabled &&
    w.active &&
    (student
      ? w.inDates && w.hours > 0 && (!w.status || w.status === "rejected")
      : supervisor
        ? w.status === "pending"
        : role === "Faculty Adviser" && !!w.id);
  return (
    <>
      {header}
      <section className="panel">
        <label className="field">
          Reporting week
          <select
            disabled={busy}
            value={key(w)}
            onChange={(e) => {
              if (discard()) {
                setFilter(e.target.value);
                setDirty(false);
                setNotice("");
              }
            }}
          >
            {data.weeks.map((r) => (
              <option key={key(r)} value={key(r)}>
                {r.start} to {r.end} / {r.student} / {r.company} /{" "}
                {r.status ?? "unsubmitted"}
              </option>
            ))}
          </select>
        </label>
        <h2>
          {w.student} / {w.title}
        </h2>
        <Status>
          {w.status
            ? w.status[0].toUpperCase() + w.status.slice(1)
            : "Unsubmitted"}
        </Status>
        <h3>Current attendance / {w.hours} hours</h3>
        <p>
          Includes pending and approved days. See the history for the entries at
          submission and review.
        </p>
        {w.entries.map((d) => (
          <p key={d.id}>
            <strong>
              {d.date} / {d.hours} hours / {d.status}
            </strong>{" "}
            {d.activity}
          </p>
        ))}
        {!w.hours && <p>No eligible daily entries remain for this week.</p>}
        {w.tasks && (
          <>
            <h3>Tasks and accomplishments</h3>
            <p>{w.tasks}</p>
          </>
        )}
        {w.remarks && <p>Supervisor remarks: {w.remarks}</p>}
        {w.events.map(
          (e, i) =>
            e.type === "remark" && <p key={i}>Faculty remark: {e.text}</p>,
        )}
      </section>
      {feedback}
      {canWrite && (
        <form
          key={w.version + key(w)}
          className="functional-form panel"
          onChange={() => setDirty(true)}
          onSubmit={(e) => {
            e.preventDefault();
            const fields = new FormData(e.currentTarget);
            setFilter(key(w));
            void save({
              type: action,
              placement: w.placement,
              week: w.week,
              version: w.version,
              text: String(fields.get("text")).trim(),
              decision: supervisor ? fields.get("decision") : undefined,
            });
          }}
        >
          <fieldset className="form-grid" disabled={busy}>
            {supervisor && (
              <label className="field">
                Decision
                <select name="decision" required defaultValue="">
                  <option value="" disabled>
                    Choose a decision
                  </option>
                  <option value="approved" disabled={!w.hours}>
                    Approve
                  </option>
                  <option value="rejected">Reject</option>
                </select>
              </label>
            )}
            <label className="field">
              {student
                ? "Weekly tasks and accomplishments"
                : supervisor
                  ? "Supervisor remarks"
                  : "Faculty monitoring remarks"}
              <textarea
                name="text"
                required
                maxLength={2000}
                defaultValue={student ? (w.tasks ?? "") : ""}
              />
            </label>
          </fieldset>
          <button className="primary-action" disabled={busy}>
            {student
              ? w.id
                ? "Resubmit weekly report"
                : "Submit weekly report"
              : supervisor
                ? "Save decision"
                : "Add faculty remark"}
          </button>
        </form>
      )}
      {!!w.events.length && (
        <details className="panel">
          <summary>Report history ({w.events.length})</summary>
          {w.events.map((e, i) => (
            <article key={i}>
              <h3>
                {e.type === "submit"
                  ? "Student submission"
                  : e.type === "remark"
                    ? "Faculty remark"
                    : "Supervisor " + e.decision}{" "}
                /{" "}
                {new Date(e.at).toLocaleString("en-PH", {
                  timeZone: "Asia/Manila",
                })}
              </h3>
              <p>{e.text}</p>
              {e.snapshot.map((d) => (
                <p key={d.id}>
                  {d.date} / {d.hours} hours / {d.status} / {d.activity}
                </p>
              ))}
            </article>
          ))}
        </details>
      )}
    </>
  );
}
