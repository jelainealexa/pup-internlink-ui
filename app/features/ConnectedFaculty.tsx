"use client";
import { useState, useEffect, type FormEvent } from "react";
import { FacultySections, useFacultyWrite } from "./FacultySections";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Back, Field, PageHeader, Table } from "../components/ui";
import {
  departments,
  facultyDirectory,
  type Adviser,
} from "../lib/facultyDirectory";

const base = "/dashboard/faculty";
function name(row: Adviser) {
  return row.users.first_name + " " + row.users.last_name;
}
export function ConnectedFaculty({ token }: { token: string }) {
  const path = usePathname();
  const [writes, setWrites] = useState(false);
  const save = useFacultyWrite(token);
  const [rows, setRows] = useState<Adviser[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [options, setOptions] = useState<
    { value: string; label: string }[] | null
  >(null);
  const editing = path.endsWith("/edit");
  const create = path === base + "/create";
  useEffect(() => {
    if (!create && !editing) return;
    const ctrl = new AbortController();
    fetch("/api/coordinator/departments", {
      headers: { Authorization: "Bearer " + token },
      cache: "no-store",
      redirect: "error",
      signal: ctrl.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw Error();
        if (create && !ctrl.signal.aborted)
          setWrites(response.headers.get("X-Faculty-Writes") === "enabled");
        const data = departments.parse(await response.json());
        if (!ctrl.signal.aborted)
          setOptions(
            data.map((d) => ({
              value: d.department_code,
              label: d.department_name + " (" + d.department_code + ")",
            })),
          );
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setFailed(true);
      });
    return () => ctrl.abort();
  }, [token, create, editing]);
  useEffect(() => {
    if (create) return;
    const ctrl = new AbortController();
    fetch("/api/coordinator/faculty", {
      headers: { Authorization: "Bearer " + token },
      cache: "no-store",
      redirect: "error",
      signal: ctrl.signal,
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const data = facultyDirectory.parse(await r.json());
        if (!ctrl.signal.aborted) {
          setWrites(r.headers.get("X-Faculty-Writes") === "enabled");
          setRows(data);
        }
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setFailed(true);
      });
    return () => ctrl.abort();
  }, [token, create]);
  if (failed)
    return (
      <section className="panel">
        <h1>Faculty records unavailable</h1>
        <p role="alert">Could not load faculty accounts.</p>
        <button
          className="secondary-action"
          onClick={() => window.location.reload()}
        >
          Retry
        </button>
      </section>
    );
  if ((!create && !rows) || ((create || editing) && !options))
    return <p role="status">Loading faculty records...</p>;
  if (path === base)
    return (
      <>
        <PageHeader
          title="Faculty Management"
          description="Faculty Adviser accounts"
        >
          <Link className="primary-action" href={base + "/create"}>
            Add Faculty Adviser
          </Link>
        </PageHeader>
        <label className="field">
          Search faculty
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <Table
          caption="Faculty records"
          headers={[
            "Faculty name",
            "Faculty number",
            "Department",
            "Email",
            "Status",
          ]}
          rows={(rows ?? [])
            .filter((r) =>
              [name(r), r.faculty_no, r.users.email, r.department_code].some(
                (v) => v.toLowerCase().includes(query.trim().toLowerCase()),
              ),
            )
            .map((r) => [
              <Link
                key={r.faculty_no}
                href={base + "/" + encodeURIComponent(r.faculty_no)}
              >
                {name(r)}
              </Link>,
              r.faculty_no,
              r.department_code,
              r.users.email,
              r.users.account_status,
            ])}
        />
      </>
    );
  const item = rows?.find(
    (r) => encodeURIComponent(r.faculty_no) === path.split("/")[3],
  );
  if (!create && !item)
    return (
      <>
        <Back href={base}>Faculty records</Back>
        <PageHeader title="Faculty record not found" />
      </>
    );
  if (item && !path.endsWith("/edit"))
    return (
      <>
        <Back href={base}>Faculty records</Back>
        <PageHeader title={name(item)} description="Faculty Adviser account">
          <Link href={path + "/edit"} className="secondary-action">
            Edit Faculty Account
          </Link>
        </PageHeader>
        <section className="panel">
          <h2>Account details</h2>
          <dl>
            {[
              ["Faculty number", item.faculty_no],
              ["Department", item.department_code],
              ["Registered email", item.users.email],
              ["Account status", item.users.account_status],
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </section>
        {writes && item.users.account_status === "active" && (
          <FacultySections token={token} number={item.faculty_no} />
        )}
      </>
    );
  async function validate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setNotice("");
    const commit =
      writes &&
      (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") ===
        "save";
    const command = {
      type: "faculty.save",
      id: item?.faculty_no,
      ...Object.fromEntries(form),
    };
    try {
      if (commit) {
        setNotice(
          await save(
            command,
            item
              ? {
                  updatedAt: item.users.updated_at,
                  oldDepartment: item.department_code,
                }
              : undefined,
          ),
        );
        return;
      }
      const response = await fetch("/api/validate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        redirect: "error",
        body: JSON.stringify(command),
      });
      const result = await response.json();
      if ([404, 409, 422].includes(response.status)) {
        setNotice(
          result.issues
            .map(
              (i: { field: string; message: string }) =>
                i.field + " - " + i.message,
            )
            .join(". "),
        );
        return;
      }
      if (!response.ok || result.saved !== false || result.fieldsValid !== true)
        throw Error();
      setNotice(
        "Field and database checks passed. Nothing saved. " +
          result.mappingGaps.join(". "),
      );
    } catch {
      setNotice(
        commit
          ? "Save could not be confirmed. Reload to check."
          : "Could not validate these fields. No changes were saved.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Back href={base}>Faculty records</Back>
      <PageHeader
        title={create ? "Add Faculty Adviser" : "Edit Faculty Account"}
        description={
          writes
            ? "Registration creates a pending profile. Linked emails and access changes require a separate workflow."
            : "Check the proposed account details without saving or inviting anyone."
        }
      />
      <form
        className="panel functional-form"
        onSubmit={validate}
        onChange={() => setNotice("")}
      >
        <fieldset
          className="form-grid"
          disabled={busy}
          style={{ border: 0, padding: 0 }}
        >
          <Field
            label="Faculty number"
            name="facultyNumber"
            value={item?.faculty_no}
            readOnly={!!item}
          />
          <Field
            label="Department"
            name="departmentCode"
            value={item?.department_code}
            options={options ?? []}
          />
          <Field
            label="First name"
            name="firstName"
            value={item?.users.first_name}
          />
          <Field
            label="Last name"
            name="lastName"
            value={item?.users.last_name}
          />
          <Field
            label="Registered email"
            name="email"
            type="email"
            value={item?.users.email}
          />
          <Field
            label="Proposed account status"
            name="status"
            value={item?.users.account_status ?? "pending"}
            options={
              !writes &&
              item &&
              ["active", "inactive"].includes(item.users.account_status)
                ? [
                    { value: "active", label: "Active" },
                    { value: "inactive", label: "Deactivated" },
                  ]
                : [
                    {
                      value: item?.users.account_status ?? "pending",
                      label:
                        item?.users.account_status === "suspended"
                          ? "Suspended"
                          : item?.users.account_status === "active"
                            ? "Active"
                            : item?.users.account_status === "inactive"
                              ? "Deactivated"
                              : "Pending activation",
                    },
                  ]
            }
          />
          {!options?.length && (
            <p role="alert">No registered departments are available.</p>
          )}
        </fieldset>
        <p role="status">{notice}</p>
        <div className="action-bar">
          <button
            disabled={busy || !options?.length}
            className="primary-action"
          >
            Validate faculty account
          </button>
          {writes && (
            <button
              className="primary-action"
              value="save"
              disabled={
                busy || !options?.length || !!(item && !item.users.updated_at)
              }
            >
              {create ? "Register pending faculty" : "Save faculty changes"}
            </button>
          )}
          <Link className="secondary-action" href={base}>
            Cancel
          </Link>
        </div>
      </form>
    </>
  );
}
