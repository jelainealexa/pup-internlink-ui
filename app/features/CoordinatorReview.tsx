"use client";
import { useState, useEffect, type FormEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { z } from "zod";
import { RequirementFields } from "./Requirements";
import { Back, PageHeader, Table } from "../components/ui";
import type { Requirement } from "../lib/domain";

const phases = {
  before: "Before Internship",
  during: "During Internship",
  after: "After Internship",
} as const;
const catalog = z.array(
  z.object({
    requirement_id: z.int().positive(),
    requirement_name: z.string().min(1),
    req_description: z.string().nullable(),
    phase: z.enum(["before", "during", "after"]),
    is_mandatory: z.boolean(),
    required_to_apply: z.boolean(),
  }),
);
type Entry = Requirement & { requiredToApply: boolean };
const base = "/dashboard/requirements";

export function CoordinatorReview({ token }: { token: string }) {
  const path = usePathname();
  const [rows, setRows] = useState<Entry[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [phase, setPhase] = useState("");
  const editId = path.match(/\/(\d+)\/edit$/)?.[1];
  const create = path === base + "/create";
  useEffect(() => {
    if (create) return;
    const ctrl = new AbortController();
    fetch("/api/coordinator/requirements", {
      headers: { Authorization: "Bearer " + token },
      signal: ctrl.signal,
      redirect: "error",
      cache: "no-store",
    })
      .then(async (response) => {
        if (!response.ok) throw Error();
        const data = catalog.parse(await response.json());
        if (!ctrl.signal.aborted)
          setRows(
            data.map((row) => ({
              id: String(row.requirement_id),
              name: row.requirement_name,
              description: row.req_description ?? "",
              phase: phases[row.phase],
              classification: row.is_mandatory ? "Mandatory" : "Optional",
              requiredToApply: row.required_to_apply,
            })),
          );
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setFailed(true);
      });
    return () => ctrl.abort();
  }, [token, attempt, create]);

  async function check(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/validate", {
        method: "POST",
        redirect: "error",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          type: "requirement.save",
          id: editId,
          input: { ...input, requiredToApply: input.requiredToApply === "yes" },
        }),
      });
      const result = await response.json();
      if (response.status === 422) {
        setMessage(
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
      setMessage(
        "Field checks passed. Nothing saved. " + result.mappingGaps.join(". "),
      );
    } catch {
      setMessage("Validation unavailable. Nothing saved.");
    } finally {
      setBusy(false);
    }
  }

  if (failed)
    return (
      <section className="panel">
        <h1>Requirements unavailable</h1>
        <p role="alert">The catalog could not be loaded.</p>
        <button
          className="secondary-action"
          onClick={() => {
            setFailed(false);
            retry(attempt + 1);
          }}
        >
          Retry loading
        </button>
      </section>
    );
  if (!create && !rows) return <p role="status">Loading requirements...</p>;
  const definition = rows?.find((r) => r.id === editId);
  if (editId && !definition)
    return (
      <>
        <Back href={base}>Master requirements</Back>
        <PageHeader title="Requirement not found" />
      </>
    );
  if (create || editId)
    return (
      <>
        <Back href={base}>Master requirements</Back>
        <PageHeader
          title={create ? "Add requirement" : "Edit requirement"}
          description="Check the proposed changes. This catalog is currently read-only."
        />
        <form
          className="panel"
          onSubmit={check}
          onChange={() => setMessage("")}
        >
          <fieldset disabled={busy} style={{ border: 0, padding: 0 }}>
            <RequirementFields definition={definition} />
            <label className="field">
              Required to apply
              <select
                name="requiredToApply"
                defaultValue={definition?.requiredToApply ? "yes" : "no"}
              >
                <option value="no">No</option>
                <option value="yes">Yes</option>
              </select>
            </label>
          </fieldset>
          <div className="action-bar">
            <button className="primary-action" disabled={busy}>
              {busy ? "Checking..." : "Validate requirement"}
            </button>
            <Link className="secondary-action" href={base}>
              Cancel
            </Link>
          </div>
          <p role="status">{message}</p>
        </form>
      </>
    );
  const list = rows ?? [];
  if (path === "/dashboard")
    return (
      <>
        <PageHeader
          title="Requirements overview"
          description="Document checklist"
        />
        <section className="panel">
          <h2>Requirements</h2>
          <p>
            {list.length} requirements &middot;{" "}
            {list.filter((r) => r.requiredToApply).length} required to apply
          </p>
          <Link href={base} className="primary-action">
            View requirements
          </Link>
        </section>
      </>
    );
  return (
    <>
      <PageHeader
        title="Requirements"
        description="Manage the documents students submit at each internship stage."
      >
        <Link href={base + "/create"} className="primary-action">
          + Add Requirement
        </Link>
      </PageHeader>
      <div className="form-grid">
        <label className="field">
          Search requirements
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <label className="field">
          Internship phase
          <select value={phase} onChange={(e) => setPhase(e.target.value)}>
            <option value="">All phases</option>
            {Object.values(phases).map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
      </div>
      <Table
        caption="Master requirements"
        headers={[
          "Requirement",
          "Phase",
          "Classification",
          "Required to apply",
          "Actions",
        ]}
        rows={list
          .filter(
            (r) =>
              (!phase || phase === r.phase) &&
              (r.name + " " + r.description)
                .toLowerCase()
                .includes(search.trim().toLowerCase()),
          )
          .map((r) => [
            r.name,
            r.phase,
            r.classification,
            r.requiredToApply ? "Yes" : "No",
            <Link key={r.id} href={base + "/" + r.id + "/edit"}>
              Edit requirement
            </Link>,
          ])}
      />
    </>
  );
}
