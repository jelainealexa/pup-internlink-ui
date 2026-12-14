"use client";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { PageHeader, Details, Status } from "../components/ui";
import {
  attendanceData,
  workedMinutes,
  type AttendanceData,
  type DailyRecord,
} from "../lib/attendanceData";
import type { Role } from "../lib/domain";

const endpoint = "/api/attendance";
type Placement = AttendanceData["placements"][number];
type Save = (command: object) => void;
function ShiftForm({
  placement,
  today,
  record,
  live,
  busy,
  save,
  mark,
}: {
  placement: Placement;
  today: string;
  record?: DailyRecord;
  live?: boolean;
  busy: boolean;
  save: Save;
  mark: () => void;
}) {
  const clock = live ? placement.clock : null;
  const [start, setStart] = useState(clock?.start ?? record?.start ?? "");
  const [finish, setFinish] = useState(record?.finish ?? "");
  const [pause, setPause] = useState(String(record?.pause ?? 0));
  const minutes =
    start && finish ? workedMinutes(start, finish, Number(pause)) : null;
  const invalid = minutes !== null && (minutes <= 0 || minutes > 720);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (invalid) return;
    const fields = new FormData(event.currentTarget);
    const common = {
      placement: placement.id,
      pause: Number(pause),
      activity: String(fields.get("activity")).trim(),
    };
    if (clock)
      save({
        ...common,
        type: "out",
        revision: clock.revision,
        finish: finish || undefined,
      });
    else
      save({
        ...common,
        type: record ? "correct" : "log",
        id: record?.id,
        version: record?.version,
        date: record?.date ?? fields.get("date"),
        start,
        finish,
      });
  }
  return (
    <form className="functional-form" onChange={mark} onSubmit={submit}>
      <fieldset className="form-grid" disabled={busy}>
        <label className="field">
          Work date
          <input
            type="date"
            required
            name="date"
            defaultValue={clock?.date ?? record?.date ?? today}
            min={placement.start}
            max={today}
            readOnly={!!clock || !!record}
          />
        </label>
        <label className="field">
          Time in
          <input
            type="time"
            name="start"
            required
            readOnly={!!clock}
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </label>
        <label className="field">
          Time out
          <input
            type="time"
            name="finish"
            required={!clock || clock.date !== today}
            value={finish}
            onChange={(e) => setFinish(e.target.value)}
          />
          {clock && clock.date === today && (
            <small>Leave blank to use the current Manila time.</small>
          )}
        </label>
        <label className="field">
          Break (minutes)
          <input
            type="number"
            name="pause"
            required
            min={0}
            max={1439}
            value={pause}
            onChange={(e) => setPause(e.target.value)}
          />
        </label>
        <label className="field">
          Daily accomplishments
          <textarea
            name="activity"
            required
            maxLength={2000}
            defaultValue={record?.activity}
          />
        </label>
      </fieldset>
      {invalid ? (
        <p role="alert">
          Time out must follow time in. Work after breaks must be between 1
          minute and 12 hours.
        </p>
      ) : (
        minutes !== null && (
          <p>Working time: {(minutes / 60).toFixed(2)} hours</p>
        )
      )}
      <button className="primary-action" disabled={busy || invalid}>
        {clock
          ? "Time out and submit"
          : record
            ? "Resubmit correction"
            : "Submit daily record"}
      </button>
    </form>
  );
}

export function ConnectedAttendance({
  token,
  role,
}: {
  token: string;
  role: Role;
}) {
  const [data, setData] = useState<
    (AttendanceData & { enabled: boolean }) | null
  >(null);
  const [error, setError] = useState(false);
  const [notice, setNotice] = useState("");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const [filter, setFilter] = useState("");
  const sending = useRef(false);
  const receipt = useRef({ key: "", id: "" });
  const selected = useSearchParams().get("placement");
  const router = useRouter();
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
        const result = attendanceData.parse(raw);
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
      refresh("Attendance updated.");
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
      title={supervisor ? "Attendance reviews" : "Daily time records"}
      description="Manila time / One daily record per placement and work date"
    >
      <Link
        href="/dashboard/progress/weekly/create"
        className="secondary-action"
      >
        Weekly reports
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
          <p role="alert">Could not load attendance. Reload to try again.</p>
        ) : (
          <p role="status">Loading attendance...</p>
        )}
      </>
    );
  const p = selected
    ? data.placements.find((v) => String(v.id) === selected)
    : data.placements[0];
  if (!p)
    return (
      <>
        {header}
        <section className="panel">
          <p>
            {selected
              ? "Placement unavailable."
              : "No placements are assigned yet."}
          </p>
          <Link
            href={selected ? "/dashboard/attendance" : "/dashboard/placements"}
          >
            {selected ? "All attendance" : "View placements"}
          </Link>
        </section>
      </>
    );
  const records = data.records.filter((r) => r.placement === p.id);
  const active = p.status === "active" && !p.locked;
  const inRange = data.today >= p.start && data.today <= p.end;
  const writable = data.enabled && active && student && inRange;
  const hasToday = records.some((r) => r.date === data.today);
  const shared = {
    placement: p,
    today: data.today,
    busy,
    save,
    mark: () => setDirty(true),
  };
  const shown = records.filter((r) => !filter || r.status === filter);
  return (
    <>
      {header}
      {data.placements.length > 1 && (
        <label className="field">
          Placement
          <select
            disabled={busy}
            value={p.id}
            onChange={(e) => {
              if (discard())
                router.push(
                  "/dashboard/attendance?placement=" + e.target.value,
                );
            }}
          >
            {data.placements.map((v) => (
              <option value={v.id} key={v.id}>
                {v.student} / {v.title} / {v.start} (
                {
                  data.records.filter(
                    (r) => r.placement === v.id && r.status === "pending",
                  ).length
                }{" "}
                pending)
              </option>
            ))}
          </select>
        </label>
      )}
      <section className="panel">
        <h2>{p.student}</h2>
        <Link href={"/dashboard/placements/" + p.id}>
          {p.title} / {p.company}
        </Link>
        <p>
          {p.start} to {p.end} / {p.status}
        </p>
        <Details
          items={[
            ["Required hours", p.hours],
            ["Rendered hours", p.rendered],
            ["Approved hours", p.approved],
            ["Remaining hours", p.remaining],
          ]}
        />
        <p>
          Rendered hours include pending work. Only approved hours reduce the
          balance.
        </p>
      </section>
      {feedback}
      {!active && (
        <p className="scope-note">
          This placement is closed for attendance changes.
        </p>
      )}
      {active && student && !inRange && (
        <p className="scope-note">
          Time entry opens on the placement start date and closes after the end
          date.
        </p>
      )}
      {active && (student || supervisor) && !data.enabled && (
        <p>Attendance changes are disabled.</p>
      )}
      {writable && (
        <section className="panel">
          {p.clock ? (
            <>
              <h2>Open shift</h2>
              <ShiftForm {...shared} live />
              <button
                className="secondary-action"
                disabled={busy}
                onClick={() => {
                  if (
                    window.confirm(
                      "Cancel this time-in and discard the open shift?",
                    )
                  )
                    void save({
                      type: "cancel",
                      placement: p.id,
                      revision: p.clock?.revision,
                    });
                }}
              >
                Cancel time-in
              </button>
            </>
          ) : (
            <>
              <h2>Today / {data.today}</h2>
              {hasToday ? (
                <p>Today already has a record. Check its status below.</p>
              ) : (
                <button
                  className="primary-action"
                  disabled={busy}
                  onClick={() => {
                    if (discard()) void save({ type: "in", placement: p.id });
                  }}
                >
                  Time in now
                </button>
              )}
            </>
          )}
          <details>
            <summary>Log a completed shift</summary>
            <ShiftForm {...shared} />
          </details>
        </section>
      )}
      <section className="panel">
        <h2>Attendance history</h2>
        <label className="field">
          Review status
          <select
            value={filter}
            onChange={(e) => {
              if (discard()) {
                setDirty(false);
                setFilter(e.target.value);
              }
            }}
          >
            <option value="">All statuses</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>
        </label>
        {!shown.length && (
          <p>
            {records.length ? "No matching records." : "No daily records yet."}
          </p>
        )}
        {shown.map((r) => (
          <article key={r.version} className="panel">
            <h3>
              {r.date} / {r.hours} hours
            </h3>
            <Status>{r.status[0].toUpperCase() + r.status.slice(1)}</Status>
            {r.start && (
              <p>
                {r.start} to {r.finish} / {r.pause} minutes of breaks
              </p>
            )}
            <p>{r.activity}</p>
            {r.remarks && <p>Supervisor remarks: {r.remarks}</p>}
            {r.reviewed && (
              <p>
                Reviewed{" "}
                {new Date(r.reviewed).toLocaleString("en-PH", {
                  timeZone: "Asia/Manila",
                })}
              </p>
            )}
            {writable && r.status === "rejected" && (
              <details>
                <summary>Correct entry</summary>
                <ShiftForm {...shared} record={r} />
              </details>
            )}
            {active && data.enabled && supervisor && r.status === "pending" && (
              <form
                className="functional-form"
                onChange={() => setDirty(true)}
                onSubmit={(e) => {
                  e.preventDefault();
                  const fields = new FormData(e.currentTarget);
                  void save({
                    type: "review",
                    placement: p.id,
                    id: r.id,
                    version: r.version,
                    decision: fields.get("decision"),
                    remarks: String(fields.get("remarks")).trim(),
                  });
                }}
              >
                <fieldset className="form-grid" disabled={busy}>
                  <label className="field">
                    Decision
                    <select name="decision" defaultValue="" required>
                      <option value="" disabled>
                        Choose a decision
                      </option>
                      <option value="approved">Approve</option>
                      <option value="rejected">Reject</option>
                    </select>
                  </label>
                  <label className="field">
                    Supervisor remarks
                    <textarea name="remarks" required maxLength={2000} />
                  </label>
                </fieldset>
                <button className="primary-action" disabled={busy}>
                  Save decision
                </button>
              </form>
            )}
          </article>
        ))}
      </section>
    </>
  );
}
