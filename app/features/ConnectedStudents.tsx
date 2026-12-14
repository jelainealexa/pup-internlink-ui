"use client";
import Link from "next/link";
import { useEffect, useState, useRef, type FormEvent } from "react";
import { usePathname } from "next/navigation";
import { z } from "zod";
import { studentRows, programRows } from "../lib/studentDirectory";
import { Back, Field, PageHeader, Status, Table } from "../components/ui";
const base = "/dashboard/students";
const catalog = z.object({ programs: programRows, registration: z.boolean() });
export function ConnectedStudents({
  token,
  adviser,
}: {
  token: string;
  adviser: boolean;
}) {
  const path = usePathname();
  const create = path === base + "/create";
  const [rows, setRows] = useState<z.infer<typeof studentRows> | null>(null);
  const [options, setOptions] = useState<z.infer<typeof catalog> | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [temporary, setTemporary] = useState("");
  const request = useRef({ body: "", id: "" });
  useEffect(() => {
    if (create && !adviser) return;
    const ctrl = new AbortController();
    fetch("/api/students" + (create ? "?view=programs" : ""), {
      headers: { Authorization: "Bearer " + token },
      cache: "no-store",
      redirect: "error",
      signal: ctrl.signal,
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const data = await r.json();
        if (ctrl.signal.aborted) return;
        if (create) setOptions(catalog.parse(data));
        else setRows(studentRows.parse(data));
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setFailed(true);
      });
    return () => ctrl.abort();
  }, [create, adviser, token]);
  if (create && !adviser)
    return (
      <PageHeader title="Only Faculty Advisers can pre-register students" />
    );
  if (failed)
    return (
      <section className="panel">
        <p role="alert">
          Student records unavailable. Check your connection and access.
        </p>
        <button
          className="secondary-action"
          onClick={() => window.location.reload()}
        >
          Retry
        </button>
      </section>
    );
  if (!create) {
    if (!rows) return <p role="status">Loading students...</p>;
    if (path !== base && path !== "/dashboard") {
      const student = rows.find(
        (s) => base + "/" + encodeURIComponent(s.student_no) === path,
      );
      return (
        <>
          <Back href={base}>Students</Back>
          {student ? (
            <>
              <PageHeader
                title={student.first_name + " " + student.last_name}
                description={student.student_no}
              />
              <section className="panel">
                <h2>Student information</h2>
                <dl>
                  {[
                    ["Email", student.email],
                    ["Program", student.program_code],
                    ["Year level", student.year_level],
                    ["Section", student.section],
                    ["Faculty number", student.adviser_id ?? "Unassigned"],
                    ["Account status", student.account_status],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            </>
          ) : (
            <PageHeader title="Student record unavailable" />
          )}
        </>
      );
    }
    const filtered = rows.filter(
      (s) =>
        (!status || status === s.account_status) &&
        [
          s.student_no,
          s.first_name + " " + s.last_name,
          s.program_code,
          s.section,
        ].some((x) => x.toLowerCase().includes(query.trim().toLowerCase())),
    );
    return (
      <>
        <PageHeader
          title={adviser ? "Assigned students" : "Students"}
          description={
            rows.length +
            " registered students, " +
            rows.filter((s) => s.account_status === "pending").length +
            " pending activation"
          }
        >
          {adviser && (
            <Link className="primary-action" href={base + "/create"}>
              Add / Pre-Register Student
            </Link>
          )}
        </PageHeader>
        <div className="form-grid">
          <label className="field">
            Search students
            <input
              type="search"
              placeholder="Student name, number, program or section"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <label className="field">
            Account status
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">All statuses</option>
              {["active", "pending", "inactive", "suspended"].map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </label>
        </div>
        <Table
          headers={[
            "Student",
            "Student number",
            "Program",
            "Year / section",
            "Faculty number",
            "Account status",
          ]}
          rows={filtered.map((s) => [
            <Link
              key={s.student_no}
              href={base + "/" + encodeURIComponent(s.student_no)}
            >
              {s.first_name} {s.last_name}
            </Link>,
            s.student_no,
            s.program_code,
            s.year_level + " / " + s.section,
            s.adviser_id ?? "Unassigned",
            <Status key="status">{s.account_status}</Status>,
          ])}
          empty="No matching students."
        />
      </>
    );
  }
  if (!options) return <p role="status">Loading programs...</p>;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const save =
      options?.registration &&
      (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") ===
        "register";
    const input = Object.fromEntries(new FormData(event.currentTarget));
    if (!input.contactNo) delete input.contactNo;
    const body = JSON.stringify(input);
    if (request.current.body !== body)
      request.current = { body, id: crypto.randomUUID() };
    setBusy(true);
    setNotice("");
    try {
      const r = await fetch(save ? "/api/students" : "/api/validate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        cache: "no-store",
        redirect: "error",
        body: JSON.stringify(
          save
            ? { input, requestId: request.current.id }
            : { type: "student.save", input },
        ),
      });
      const result = await r.json();
      if (!r.ok) {
        const issue = result.issues?.[0];
        setNotice(
          issue
            ? issue.field + " - " + issue.message
            : result.message || "Unable to confirm this request.",
        );
        return;
      }
      if (
        save &&
        result.saved === true &&
        typeof result.temporary === "string" &&
        result.temporary
      ) {
        setTemporary(result.temporary);
        return;
      }
      if (
        !save &&
        result.saved === false &&
        result.fieldsValid === true &&
        result.scope === "student-registration"
      ) {
        setNotice(
          "Checks passed. Nothing saved. " + result.mappingGaps.join(" "),
        );
        return;
      }
      throw Error();
    } catch {
      setNotice(
        save
          ? "Cannot confirm registration. Retry without changing the fields."
          : "Validation unavailable. Nothing saved.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Back href={base}>Students</Back>
      <PageHeader
        title="Student Pre-Registration"
        description={
          options.registration
            ? "Use an @example.test address for this synthetic account."
            : "Check student details against Supabase. Registration is disabled."
        }
      />
      {temporary ? (
        <section className="panel">
          <h2>Pending activation</h2>
          <p role="status">
            Student registered. Share this temporary password privately with the
            student. It expires 24 hours after registration.
          </p>
          <code style={{ overflowWrap: "anywhere" }}>{temporary}</code>
          <p>
            <Link className="secondary-action" href={base}>
              Return to students
            </Link>
          </p>
        </section>
      ) : (
        <form
          className="panel functional-form"
          onSubmit={submit}
          onChange={() => setNotice("")}
        >
          <fieldset
            className="form-grid"
            style={{ border: 0, padding: 0 }}
            disabled={busy}
          >
            <Field
              label="Student number"
              name="studentNumber"
              hint="Example 2023-01957-MN-0"
            />
            <Field label="Email address" name="email" type="email" />
            <Field label="First name" name="firstName" />
            <Field label="Last name" name="lastName" />
            <Field
              label="Program"
              name="program"
              options={options.programs.map((p) => ({
                value: p.program_code,
                label: p.program_name + " (" + p.program_code + ")",
              }))}
            />
            <Field
              label="Mobile number"
              name="contactNo"
              required={false}
              hint="11 digits, if provided"
            />
            <Field label="Year level" name="yearLevel" hint="Example 4" />
            <Field
              label="Section"
              name="section"
              hint="Enter the section only, for example A."
            />
          </fieldset>
          {!options.programs.length && (
            <p role="alert">No programs are registered.</p>
          )}
          <p role="status">{notice}</p>
          <div className="action-bar">
            <button
              className="primary-action"
              disabled={busy || !options.programs.length}
            >
              Validate student
            </button>
            {options.registration && (
              <button
                className="primary-action"
                value="register"
                disabled={busy || !options.programs.length}
              >
                Register student
              </button>
            )}
            <Link className="secondary-action" href={base}>
              Cancel
            </Link>
          </div>
        </form>
      )}
    </>
  );
}
