"use client";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { PageHeader, Status } from "../components/ui";
import { completionData, type CompletionData } from "../lib/completionData";
import type { Role } from "../lib/domain";
const endpoint = "/api/completion";
export function ConnectedCompletion({
  token,
  role,
}: {
  token: string;
  role: Role;
}) {
  const [data, setData] = useState<
    (CompletionData & { enabled: boolean }) | null
  >(null);
  const [error, setError] = useState(false);
  const [notice, setNotice] = useState("");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const params = useSearchParams();
  const [filter, setFilter] = useState(params.get("placement") ?? "");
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
        const result = completionData.parse(raw);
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
      refresh("Placement record updated.");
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
      title="Evaluations and completion"
      description="Review placement progress, evaluations and certificate information."
    >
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
          <p role="alert">Could not load evaluations. Reload to retry.</p>
        ) : (
          <p>Loading evaluations...</p>
        )}
      </>
    );
  const p = filter
    ? data.placements.find((item) => String(item.id) === filter)
    : data.placements[0];
  if (!p)
    return (
      <>
        {header}
        {feedback}
        <section className="panel">
          <p>
            {filter
              ? "Placement unavailable."
              : "No placements are assigned yet."}
          </p>
          <Link
            href={filter ? "/dashboard/evaluations" : "/dashboard/placements"}
          >
            {filter ? "All evaluations" : "View placements"}
          </Link>
        </section>
      </>
    );
  const adviser = role === "Faculty Adviser";
  const active = data.enabled && p.status === "active";
  const evaluate =
    active &&
    p.start <= data.today &&
    ((supervisor && !p.company_done) || (adviser && !p.adviser_done));
  const hoursReady = p.approved >= p.required && !p.open && !p.pending;
  const ready =
    hoursReady &&
    p.locked &&
    p.company_done &&
    p.adviser_done &&
    p.captured &&
    !p.missing;
  const command = { placement: p.id, version: p.version };
  function confirmAction(type: "approve" | "complete") {
    if (dirty && !discard()) return;
    if (
      window.confirm(
        type === "approve"
          ? "Approve final hours and lock daily and weekly records?"
          : "Confirm completion and release both evaluations to the student?",
      )
    ) {
      setFilter(String(command.placement));
      void save({ ...command, type });
    }
  }
  return (
    <>
      {header}
      <section className="panel">
        <label className="field">
          Placement
          <select
            disabled={busy}
            value={p.id}
            onChange={(e) => {
              if (discard()) {
                setFilter(e.target.value);
                setDirty(false);
                setNotice("");
              }
            }}
          >
            {data.placements.map((item) => (
              <option key={item.id} value={item.id}>
                {item.student} / {item.company} / {item.title} / {item.start} /
                #{item.id}
              </option>
            ))}
          </select>
        </label>
        <h2>
          {p.student} / {p.title}
        </h2>
        <Status>{p.status[0].toUpperCase() + p.status.slice(1)}</Status>
        <p>
          {p.company} &middot;{" "}
          <Link href={"/dashboard/placements/" + p.id}>Placement details</Link>
        </p>
        {p.completed && <p>Completed on {p.completed}</p>}
      </section>
      {feedback}
      <section className="panel">
        <h2>Evaluations</h2>
        {student && p.status !== "completed" && (
          <p>Scores and comments become available after completion.</p>
        )}
        {(["company", "adviser"] as const).map((kind) => {
          const result = p.results.find((r) => r.kind === kind);
          return (
            <article key={kind}>
              <h3>
                {kind === "company"
                  ? "Intern Supervisor / " + p.supervisor
                  : "Faculty Adviser / " + p.adviser}
              </h3>
              {result ? (
                <>
                  <p>
                    <strong>{result.score} / 100</strong> &middot; {result.date}
                  </p>
                  <p>{result.comments}</p>
                </>
              ) : (
                <p>
                  {(kind === "company" ? p.company_done : p.adviser_done)
                    ? "Submitted"
                    : "Not submitted"}
                </p>
              )}
            </article>
          );
        })}
        {evaluate && (
          <form
            className="functional-form"
            key={p.version}
            onChange={() => setDirty(true)}
            onSubmit={(e) => {
              e.preventDefault();
              const fields = new FormData(e.currentTarget);
              if (
                !window.confirm(
                  "Submit this evaluation? Submitted scores and comments cannot be edited.",
                )
              )
                return;
              setFilter(String(p.id));
              void save({
                ...command,
                type: "evaluate",
                score: Number(fields.get("score")),
                date: fields.get("date"),
                comments: String(fields.get("comments")).trim(),
              });
            }}
          >
            <h3>
              {supervisor ? "Performance evaluation" : "Academic evaluation"}
            </h3>
            <fieldset className="form-grid" disabled={busy}>
              <label className="field">
                Score out of 100
                <input
                  name="score"
                  type="number"
                  step="1"
                  min="1"
                  max="100"
                  required
                />
              </label>
              <label className="field">
                Evaluation date
                <input
                  name="date"
                  type="date"
                  required
                  min={p.start}
                  max={data.today}
                  defaultValue={data.today}
                />
              </label>
              <label className="field">
                Comments
                <textarea name="comments" required maxLength={2000} />
              </label>
            </fieldset>
            <button className="primary-action" disabled={busy}>
              Submit evaluation
            </button>
          </form>
        )}
      </section>
      <section className="panel">
        <h2>Completion checklist</h2>
        <p>
          {p.approved} of {p.required} hours approved &middot;{" "}
          <Link href={"/dashboard/attendance?placement=" + p.id}>
            Daily records
          </Link>
        </p>
        <ul>
          <li>{p.open ? "Close the open shift." : "No open shift."}</li>
          <li>{p.pending} pending daily or weekly reports</li>
          <li>
            {p.captured
              ? p.missing + " outstanding mandatory documents"
              : "The placement has no saved requirement list."}
          </li>
          <li>
            {Number(p.adviser_done) + Number(p.company_done)} of 2 evaluations
            submitted
          </li>
          <li>
            {p.locked
              ? "Final hours approved"
              : "Final hours awaiting supervisor approval"}
          </li>
        </ul>
        {active && supervisor && !p.locked && (
          <>
            <p>Final approval locks attendance and weekly reports.</p>
            <button
              className="primary-action"
              disabled={busy || !hoursReady}
              onClick={() => confirmAction("approve")}
            >
              Approve final hours
            </button>
          </>
        )}
        {active && adviser && (
          <button
            className="primary-action"
            disabled={busy || !ready}
            onClick={() => confirmAction("complete")}
          >
            Confirm completion
          </button>
        )}
      </section>
      {p.status === "completed" && (
        <section className="panel">
          <h2>Certificate information</h2>
          {p.certificate ? (
            <p>
              Certificate {p.certificate.number} &middot; Issued{" "}
              {p.certificate.date}
            </p>
          ) : (
            <>
              <p>
                No certificate recorded. Completion does not issue a
                certificate.
              </p>
              {role === "Coordinator" && data.enabled && p.completed && (
                <form
                  className="functional-form"
                  key={p.version}
                  onChange={() => setDirty(true)}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const fields = new FormData(e.currentTarget);
                    if (
                      !window.confirm(
                        "Record this certificate number and issue date permanently?",
                      )
                    )
                      return;
                    setFilter(String(p.id));
                    void save({
                      ...command,
                      type: "certificate",
                      number: String(fields.get("number")).trim(),
                      date: fields.get("date"),
                    });
                  }}
                >
                  <fieldset className="form-grid" disabled={busy}>
                    <label className="field">
                      Certificate number
                      <input name="number" required maxLength={100} />
                    </label>
                    <label className="field">
                      Issue date
                      <input
                        type="date"
                        name="date"
                        min={p.completed}
                        max={data.today}
                        required
                      />
                    </label>
                  </fieldset>
                  <button className="primary-action" disabled={busy}>
                    Record certificate information
                  </button>
                </form>
              )}
            </>
          )}
        </section>
      )}
    </>
  );
}
