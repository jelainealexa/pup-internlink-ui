"use client";
import Link from "next/link";
import { usePathname, useSearchParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Back, Details, PageHeader, Status, Table } from "../components/ui";
import { placementList, type PlacementList } from "../lib/placementData";

const base = "/dashboard/placements",
  apps = "/dashboard/applications",
  api = "/api/placements";
const statuses = {
  active: "Ongoing",
  completed: "Completed",
  terminated: "Terminated",
};
export function ConnectedPlacements({
  token,
  showAttendance,
}: {
  token: string;
  showAttendance: boolean;
}) {
  const path = usePathname(),
    params = useSearchParams(),
    router = useRouter();
  const [list, setList] = useState<
    (PlacementList & { enabled: boolean }) | null
  >(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [search, setSearch] = useState("");
  const [generation, setGeneration] = useState(0);
  const receipt = useRef({ key: "", id: "" });
  const sending = useRef(false);
  const status = params.get("status");
  const interns = path === "/dashboard/students";
  const [year, setYear] = useState("");
  useEffect(() => {
    const ctrl = new AbortController();
    const read = () =>
      fetch(api, {
        headers: { Authorization: "Bearer " + token },
        cache: "no-store",
        redirect: "error",
        signal: ctrl.signal,
      });
    void read()
      .then((r) => (r.status === 503 && !ctrl.signal.aborted ? read() : r))
      .then(async (r) => {
        if (!r.ok) throw Error();
        const data = await r.json();
        const result = placementList.parse(data);
        if (!ctrl.signal.aborted) {
          setError(false);
          setList(
            (prev) => prev ?? { ...result, enabled: data.enabled === true },
          );
        }
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setError(true);
      });
    return () => ctrl.abort();
  }, [token, generation]);
  function refresh() {
    if (
      dirty &&
      !window.confirm("Discard the draft and reload placement records?")
    )
      return;
    setDirty(false);
    setList(null);
    setMessage("");
    setError(false);
    setGeneration((n) => n + 1);
  }
  const reload = (
    <button className="secondary-action" disabled={busy} onClick={refresh}>
      Reload
    </button>
  );
  if (!list)
    return error ? (
      <section className="panel">
        <p role="alert">Placement records are unavailable.</p>
        {reload}
      </section>
    ) : (
      <p role="status">Loading placements...</p>
    );
  const { coordinator, candidates, placements, enabled } = list;
  const find = (...values: string[]) =>
    values.some((v) => v.toLowerCase().includes(search.trim().toLowerCase()));
  const searchField = (
    <label className="field">
      Search by student, internship or company
      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
    </label>
  );
  async function save(
    e: FormEvent<HTMLFormElement>,
    type: "create" | "terminate",
    id: number,
    version: string,
  ) {
    e.preventDefault();
    if (sending.current) return;
    const fields = new FormData(e.currentTarget);
    const command =
      type === "create"
        ? {
            type,
            id,
            version,
            start: String(fields.get("start")),
            end: String(fields.get("end")),
            hours: Number(fields.get("hours")),
          }
        : { type, id, version, reason: String(fields.get("reason")).trim() };
    if (command.type === "create" && command.start > command.end) {
      setMessage("The end date cannot be before the start date.");
      return;
    }
    if (
      command.type === "terminate" &&
      (!command.reason ||
        !window.confirm(
          "Terminate this placement? Its record and application history will remain.",
        ))
    )
      return;
    const key = JSON.stringify(command);
    if (receipt.current.key !== key)
      receipt.current = { key, id: crypto.randomUUID() };
    sending.current = true;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(api, {
        method: "POST",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        redirect: "error",
        body: JSON.stringify({ ...command, requestId: receipt.current.id }),
      });
      const body = await response.json();
      if (
        !response.ok ||
        body.saved !== true ||
        !Number.isSafeInteger(body.id)
      ) {
        setMessage(body.message || "Unable to confirm the save.");
        return;
      }
      setDirty(false);
      if (type === "create") router.replace(base + "/" + body.id);
      else {
        setList(null);
        setGeneration((n) => n + 1);
        setMessage("Placement terminated.");
      }
    } catch {
      setMessage(
        "Save could not be confirmed. Retry unchanged or reload to check.",
      );
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  const notice = message ? <p role="status">{message}</p> : null;
  const missing = (
    <>
      <Back href={base}>Placements</Back>
      <PageHeader title="Record unavailable" />
    </>
  );
  const create = path === base + "/create";
  const queue = path === apps || (create && !params.has("application"));
  if (coordinator && queue)
    return (
      <>
        <PageHeader
          title="Accepted applications"
          description="Review accepted applicants before creating placements."
        >
          {reload}
        </PageHeader>
        {searchField}
        <Table
          headers={["Student", "Internship", "Company", "Placement"]}
          rows={candidates
            .filter((c) => find(c.student, c.company, c.title, c.number))
            .map((c) => [
              <Link key={c.id} href={apps + "/" + c.id}>
                {c.student}
              </Link>,
              c.title,
              c.company,
              c.placement ? (
                <Link key={c.id} href={base + "/" + c.placement}>
                  View placement
                </Link>
              ) : (
                (c.blocker ?? (
                  <Link key={c.id} href={base + "/create?application=" + c.id}>
                    Create placement
                  </Link>
                ))
              ),
            ])}
          empty={
            search
              ? "No matching applicants."
              : "There are no accepted applications yet."
          }
        />
      </>
    );
  if (coordinator && (create || path.startsWith(apps + "/"))) {
    const c = candidates.find((c) =>
      create
        ? String(c.id) === params.get("application")
        : path === apps + "/" + c.id,
    );
    if (!c) return missing;
    return (
      <>
        <Back href={apps}>Accepted applications</Back>
        <PageHeader
          title={create ? "Create placement" : "Accepted application"}
          description={c.title + " / " + c.company}
        >
          {reload}
        </PageHeader>
        <section className="panel">
          <Details
            items={[
              ["Student", c.student],
              ["Student number", c.number],
              ["Program", c.program],
              ["Faculty Adviser", c.adviser],
              ["Intern Supervisor", c.supervisor],
              ["Posting hours", c.hours],
            ]}
          />
        </section>
        {c.placement ? (
          <Link href={base + "/" + c.placement}>View placement</Link>
        ) : c.blocker ? (
          <p role="alert">{c.blocker}</p>
        ) : !enabled ? (
          <p>Placement changes are disabled.</p>
        ) : !create ? (
          <Link
            className="primary-action"
            href={base + "/create?application=" + c.id}
          >
            Create placement
          </Link>
        ) : (
          <form
            className="panel functional-form"
            onChange={() => setDirty(true)}
            onSubmit={(e) => save(e, "create", c.id, c.version)}
          >
            <p>
              The adviser comes from the student&apos;s section. The Intern
              Supervisor comes from the posting.
            </p>
            <fieldset disabled={busy} className="form-grid">
              <label className="field">
                Start date
                <input name="start" type="date" required />
              </label>
              <label className="field">
                End date
                <input name="end" type="date" required />
              </label>
              <label className="field">
                Required hours
                <input
                  name="hours"
                  type="number"
                  required
                  min={1}
                  max={10000}
                  step={1}
                  defaultValue={c.hours ?? ""}
                />
              </label>
            </fieldset>
            <label>
              <input type="checkbox" required /> I reviewed the student,
              assignments, dates and hours.
            </label>
            {notice}
            <button disabled={busy} className="primary-action">
              {busy ? "Saving..." : "Save placement"}
            </button>
          </form>
        )}
      </>
    );
  }
  const detail = path.startsWith(base + "/");
  if (detail) {
    const p = placements.find((p) => path === base + "/" + p.id);
    if (!p) return missing;
    return (
      <>
        <Back href={base}>Placements</Back>
        <PageHeader title={p.title} description={p.company}>
          {showAttendance && (
            <Link
              className="secondary-action"
              href={"/dashboard/evaluations?placement=" + p.id}
            >
              Evaluations and completion
            </Link>
          )}
          {showAttendance && (
            <Link
              className="primary-action"
              href={"/dashboard/attendance?placement=" + p.id}
            >
              Daily time records
            </Link>
          )}
          {reload}
        </PageHeader>
        <section className="panel">
          <Status>{statuses[p.status]}</Status>
          <Details
            items={[
              ["Student", p.student],
              ["Program", p.program],
              ["Faculty Adviser", p.adviser],
              ["Intern Supervisor", p.supervisor],
              ["Start date", p.start],
              ["End date", p.end],
              ["Required hours", p.hours],
              ["Rendered hours", p.rendered],
              ["Approved hours", p.approved],
              ["Remaining hours", p.remaining],
              [
                "Completion",
                Math.min(100, Math.floor((p.approved * 100) / p.hours)) + "%",
              ],
              [
                "Faculty evaluation",
                p.facultyEvaluated ? "Submitted" : "Not submitted",
              ],
              [
                "Company evaluation",
                p.companyEvaluated ? "Submitted" : "Not submitted",
              ],
            ]}
          />
          {p.reason && <p>Termination reason: {p.reason}</p>}
        </section>
        {notice}
        {enabled && coordinator && p.status === "active" && (
          <details className="panel">
            <summary>Terminate placement</summary>
            <form
              onChange={() => setDirty(true)}
              onSubmit={(e) => save(e, "terminate", p.id, p.version)}
            >
              <label className="field">
                Termination reason
                <textarea
                  name="reason"
                  required
                  maxLength={2000}
                  disabled={busy}
                />
              </label>
              <p>
                The accepted application will still count against posting
                capacity.
              </p>
              <button className="secondary-action" disabled={busy}>
                Confirm termination
              </button>
            </form>
          </details>
        )}
      </>
    );
  }
  const rows = placements.filter(
    (p) =>
      (!status || statuses[p.status] === status) &&
      (!interns || !year || p.start.slice(0, 4) === year) &&
      find(p.student, p.title, p.company),
  );
  return (
    <>
      <PageHeader
        title={interns ? "My Interns" : "Internship placements"}
        description={
          placements.filter((p) => p.status === "active").length +
          " ongoing / " +
          placements.length +
          " total"
        }
      >
        {coordinator && (
          <Link className="primary-action" href={apps}>
            Accepted applications
          </Link>
        )}
        {reload}
      </PageHeader>
      <div className="form-grid">
        {searchField}
        {interns && (
          <label className="field">
            Placement start year
            <select value={year} onChange={(e) => setYear(e.target.value)}>
              <option value="">All years</option>
              {[...new Set(placements.map((p) => p.start.slice(0, 4)))]
                .sort()
                .reverse()
                .map((y) => (
                  <option key={y}>{y}</option>
                ))}
            </select>
          </label>
        )}
        <label className="field">
          Placement status
          <select
            value={status ?? ""}
            onChange={(e) =>
              router.replace(
                interns
                  ? "/dashboard/students?interns=true" +
                      (e.target.value ? "&status=" + e.target.value : "")
                  : base + (e.target.value ? "?status=" + e.target.value : ""),
              )
            }
          >
            <option value="">All statuses</option>
            {Object.values(statuses).map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
      </div>
      <Table
        headers={[
          "Student",
          "Internship",
          "Company",
          "Start",
          "End",
          "Approved hours",
          "Status",
        ]}
        rows={rows.map((p) => [
          <Link key={p.id} href={base + "/" + p.id}>
            {p.student}
          </Link>,
          p.title,
          p.company,
          p.start,
          p.end,
          p.approved + " / " + p.hours,
          <Status key={p.id}>{statuses[p.status]}</Status>,
        ])}
        empty={
          placements.length
            ? "No matching placements."
            : "No placements are assigned yet."
        }
      />
    </>
  );
}
