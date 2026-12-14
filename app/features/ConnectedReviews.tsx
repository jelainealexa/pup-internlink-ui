"use client";
import { useEffect, useState, useRef, type FormEvent } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Back, PageHeader, Table, Status } from "../components/ui";
import { reviewRows, type ReviewRow } from "../lib/reviews";

const endpoint = "/api/reviews";
function label(row: ReviewRow) {
  if (row.status === "accepted" && row.kind === "requirement")
    return "Approved";
  return row.status[0].toUpperCase() + row.status.slice(1);
}
export function ConnectedReviews({
  token,
  faculty,
}: {
  token: string;
  faculty: boolean;
}) {
  const path = usePathname(),
    query = useSearchParams();
  const base = faculty
    ? "/dashboard/requirements?view=submissions"
    : "/dashboard/applications";
  const title = faculty ? "Requirement reviews" : "Applications";
  const selected = faculty ? query.get("submission") : path.split("/")[3];
  const [records, setRecords] = useState<{
    rows: ReviewRow[];
    enabled: boolean;
  } | null>(null);
  const [error, setError] = useState("");
  const [generation, setGeneration] = useState(0);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [notice, setNotice] = useState("");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const request = useRef<{ key: string; id: string } | null>(null);
  const auth = { Authorization: "Bearer " + token };
  const reload = () => {
    if (
      dirty &&
      !window.confirm("Discard your draft and reload the latest review?")
    )
      return;
    setDirty(false);
    setRecords(null);
    setError("");
    setNotice("");
    setGeneration((n) => n + 1);
  };
  useEffect(() => {
    const ctrl = new AbortController();
    const read = () =>
      fetch(endpoint, {
        headers: { Authorization: "Bearer " + token },
        signal: ctrl.signal,
        redirect: "error",
        cache: "no-store",
      });
    void read()
      .then((r) => (r.status === 503 && !ctrl.signal.aborted ? read() : r))
      .then(async (r) => {
        const body = await r.json();
        if (ctrl.signal.aborted) return;
        if (!r.ok) {
          setError(body.message || "Unable to load reviews.");
          return;
        }
        const rows = reviewRows.parse(body.rows);
        setRecords(
          (previous) => previous ?? { rows, enabled: body.enabled === true },
        );
      })
      .catch(() => {
        if (!ctrl.signal.aborted)
          setError("Unable to load reviews. Try again.");
      });
    return () => ctrl.abort();
  }, [token, generation]);
  const refresh = (
    <button className="secondary-action" disabled={busy} onClick={reload}>
      Reload
    </button>
  );
  if (error || !records)
    return (
      <>
        <PageHeader title={title} />
        {error ? (
          <section className="panel">
            <p role="alert">{error}</p>
            {refresh}
          </section>
        ) : (
          <p role="status">Loading reviews...</p>
        )}
      </>
    );
  if (!selected) {
    const rows = records.rows.filter(
      (r) =>
        (filter === "all" || r.status === filter) &&
        [r.student, r.number, r.title, r.program].some((v) =>
          v?.toLowerCase().includes(search.trim().toLowerCase()),
        ),
    );
    const pending = records.rows.filter((r) => r.status === "pending").length;
    return (
      <>
        <PageHeader
          title={title}
          description={pending + " pending / " + records.rows.length + " total"}
        >
          {refresh}
        </PageHeader>
        <div className="form-grid">
          <label className="field">
            Search reviews
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <label className="field">
            Status
            <select value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="all">All statuses</option>
              <option value="pending">Pending</option>
              <option value="accepted">
                {faculty ? "Approved" : "Accepted"}
              </option>
              <option value="rejected">Rejected</option>
              {!faculty && <option value="withdrawn">Withdrawn</option>}
            </select>
          </label>
        </div>
        <Table
          headers={[
            "Student",
            "Program",
            faculty ? "Requirement" : "Internship",
            faculty ? "Submitted" : "Applied",
            "Status",
          ]}
          rows={rows.map((r) => [
            <Link
              key={r.id}
              href={base + (faculty ? "&submission=" : "/") + r.id}
            >
              {r.student}
            </Link>,
            r.program,
            r.title,
            r.submitted,
            <Status key={r.id}>{label(r)}</Status>,
          ])}
          empty={
            records.rows.length
              ? "No matching records."
              : faculty
                ? "Your assigned students have no submissions yet."
                : "Your company has no applications yet."
          }
        />
      </>
    );
  }
  const row = records.rows.find((r) => String(r.id) === selected);
  const back = <Back href={base}>{title}</Back>;
  if (!row)
    return (
      <>
        {back}
        <PageHeader title="Review unavailable" />
      </>
    );
  async function download(item: ReviewRow) {
    setBusy(true);
    setNotice("");
    try {
      const r = await fetch(
        endpoint + "?id=" + item.id + "&version=" + item.version,
        { headers: auth, cache: "no-store", redirect: "error" },
      );
      if (!r.ok) throw Error();
      const url = URL.createObjectURL(await r.blob()),
        a = document.createElement("a");
      a.href = url;
      a.download =
        r.headers
          .get("Content-Disposition")
          ?.match(/filename="([^"]+)"/)?.[1] ?? "document";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch {
      setNotice(
        "Unable to download this document. Check the current review and reload.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function save(e: FormEvent<HTMLFormElement>, item: ReviewRow) {
    e.preventDefault();
    if (busy) return;
    const values = new FormData(e.currentTarget);
    const reason = String(values.get("reason") ?? "").trim();
    const decision = String(values.get("decision"));
    if (decision === "rejected" && !reason) {
      setNotice("Enter a reason for rejection.");
      return;
    }
    const command = {
      kind: item.kind,
      id: item.id,
      version: item.version,
      decision,
      reason,
    };
    const key = JSON.stringify(command);
    if (request.current?.key !== key)
      request.current = { key, id: crypto.randomUUID() };
    setBusy(true);
    setNotice("");
    try {
      const r = await fetch(endpoint, {
        method: "POST",
        redirect: "error",
        headers: { ...auth, "Content-Type": "application/json" },
        body: JSON.stringify({ ...command, requestId: request.current.id }),
      });
      const body = await r.json();
      if (!r.ok || body.saved !== true) {
        setNotice(body.message || "Unable to confirm this decision.");
        return;
      }
      setDirty(false);
      setRecords(null);
      setGeneration((x) => x + 1);
      setNotice("Decision saved.");
    } catch {
      setNotice("Unable to confirm this decision. Reload to check its status.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {back}
      <PageHeader
        title={row.title}
        description={row.student + " / " + row.program}
      >
        {refresh}
      </PageHeader>
      <section className="panel">
        <h2>{faculty ? "Requirement submission" : "Internship application"}</h2>
        <p>
          {row.number && row.number + " / "}
          {faculty ? row.context + " internship" : row.context} /{" "}
          {row.submitted}
        </p>
        <Status>{label(row)}</Status>
        {faculty && (
          <p>
            <button
              disabled={busy}
              className="secondary-action"
              onClick={() => download(row)}
            >
              Download document
            </button>
          </p>
        )}
        {row.decided && (
          <p>
            Decision recorded{" "}
            {new Date(row.decided).toLocaleString("en-PH", {
              timeZone: "Asia/Manila",
            })}{" "}
            (Manila)
          </p>
        )}
        {row.remarks && <p>Remarks: {row.remarks}</p>}
      </section>
      {row.status === "pending" &&
        (records.enabled ? (
          <form
            className="panel functional-form"
            onSubmit={(e) => save(e, row)}
            onChange={() => setDirty(true)}
          >
            <fieldset className="form-grid" disabled={busy}>
              <label className="field">
                Decision
                <select name="decision" defaultValue="" required>
                  <option value="" disabled>
                    Select decision
                  </option>
                  <option value="accepted">
                    {faculty ? "Approve" : "Accept"}
                  </option>
                  <option value="rejected">Reject</option>
                </select>
              </label>
              <label className="field">
                Remarks (required for rejection)
                <textarea name="reason" maxLength={2000} />
              </label>
            </fieldset>
            <p>
              Students can see these remarks. A saved decision is final for this{" "}
              {faculty ? "submission" : "application"}.
            </p>
            <button disabled={busy} className="primary-action">
              {busy ? "Saving..." : "Save decision"}
            </button>
          </form>
        ) : (
          <p>Decision saving is disabled.</p>
        ))}
      {notice && <p role="status">{notice}</p>}
    </>
  );
}
