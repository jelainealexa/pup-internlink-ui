"use client";
import { useRouter } from "next/navigation";
import { useState, useEffect, useRef } from "react";
import { sectionList, type SectionRow } from "../lib/facultyDirectory";

export function useFacultyWrite(token: string) {
  const router = useRouter();
  const receipt = useRef({ body: "", id: "" });
  return async (command: object, expected?: object) => {
    const body = JSON.stringify({ command, expected });
    if (receipt.current.body !== body)
      receipt.current = { body, id: crypto.randomUUID() };
    const response = await fetch("/api/coordinator/faculty-write", {
      method: "POST",
      redirect: "error",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
      body: JSON.stringify({
        command,
        expected,
        requestId: receipt.current.id,
      }),
    });
    const result = await response.json();
    if (response.ok && result.saved === true) {
      if ("type" in command && command.type === "faculty.assign-section")
        window.location.reload();
      else
        router.replace(
          "/dashboard/faculty/" +
            encodeURIComponent(
              (command as { facultyNumber: string }).facultyNumber,
            ),
        );
      return "Saved.";
    }
    return typeof result.message === "string"
      ? result.message
      : "Unable to confirm save.";
  };
}
export function FacultySections({
  token,
  number,
}: {
  token: string;
  number: string;
}) {
  const [rows, setRows] = useState<SectionRow[] | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const save = useFacultyWrite(token);
  useEffect(() => {
    const ctrl = new AbortController();
    fetch("/api/coordinator/faculty-write", {
      headers: { Authorization: "Bearer " + token },
      signal: ctrl.signal,
      cache: "no-store",
      redirect: "error",
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const list = sectionList.parse(await r.json());
        if (!ctrl.signal.aborted) setRows(list);
      })
      .catch(() => {
        if (!ctrl.signal.aborted)
          setNotice("Unable to load registered sections.");
      });
    return () => ctrl.abort();
  }, [token]);
  const label = (s: SectionRow) =>
    s.program_code +
    " / Year " +
    s.year_level +
    " / " +
    s.section +
    " (" +
    s.students +
    " students)";
  const current = rows?.filter((s) => s.adviser === number) ?? [];
  const available = rows?.filter((s) => s.adviser !== number) ?? [];
  return (
    <section className="panel">
      <h2>Section assignments</h2>
      {rows && (
        <details>
          <summary>Assign a new section before registration</summary>
          <form
            className="functional-form"
            onSubmit={async (event) => {
              event.preventDefault();
              const fields = new FormData(event.currentTarget);
              setBusy(true);
              setNotice("");
              try {
                setNotice(
                  await save({
                    type: "faculty.assign-section",
                    facultyNumber: number,
                    program: String(fields.get("program")).trim(),
                    year: Number(fields.get("year")),
                    section: String(fields.get("section")).trim(),
                    revision: "new",
                  }),
                );
              } catch {
                setNotice(
                  "Assignment could not be confirmed. Reload before retrying.",
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            <fieldset disabled={busy} className="form-grid">
              <label className="field">
                Program code
                <input name="program" required maxLength={10} />
              </label>
              <label className="field">
                Year level
                <input name="year" type="number" min={1} required />
              </label>
              <label className="field">
                Section
                <input name="section" maxLength={10} required />
              </label>
              <button className="primary-action">Assign new section</button>
            </fieldset>
          </form>
        </details>
      )}
      {rows && (
        <p>{current.map(label).join(", ") || "No sections assigned."}</p>
      )}
      {available.length > 0 && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const s =
              available[Number(new FormData(e.currentTarget).get("section"))];
            if (!s) return;
            setBusy(true);
            try {
              setNotice(
                await save({
                  type: "faculty.assign-section",
                  facultyNumber: number,
                  program: s.program_code,
                  year: s.year_level,
                  section: s.section,
                  revision: s.revision,
                }),
              );
            } catch {
              setNotice("Cannot confirm assignment. Reload to check.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <label className="field">
            Registered section
            <select
              name="section"
              required
              defaultValue=""
              disabled={busy}
              onChange={() => setNotice("")}
            >
              <option value="">Select a section</option>
              {available.map((s, i) => (
                <option key={i} value={i}>
                  {label(s)} - {s.adviser ?? "Unassigned"}
                </option>
              ))}
            </select>
          </label>
          <p>
            Assigning a section changes the adviser for every student in it.
            Existing placements keep their assigned adviser.
          </p>
          <button className="primary-action" disabled={busy}>
            Assign section
          </button>
        </form>
      )}
      <p role="status">{notice}</p>
    </section>
  );
}
