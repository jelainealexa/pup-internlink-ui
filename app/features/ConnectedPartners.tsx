"use client";
import {
  useEffect,
  useState,
  useRef,
  type ReactNode,
  type FormEvent,
} from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { PageHeader, Back, Field, Table, Status } from "../components/ui";
import {
  companyVersion,
  moa,
  partnerData,
  type Partners,
} from "../lib/partnerData";

const base = "/dashboard/partners",
  jobs = "/dashboard/internships";
const companyUrl = (id: number) => base + "/" + id;
const jobUrl = (id: number) => jobs + "/" + id;
type Company = Partners["companies"][number];
function Agreement({ c }: { c?: Company }) {
  return (
    <>
      <Field
        label="MOA start"
        name="moaStart"
        type="date"
        value={c?.moa_start}
      />
      <Field label="MOA end" name="moaEnd" type="date" value={c?.moa_end} />
      <Field
        label="Partnership status"
        name="active"
        value={c?.is_active ? "yes" : "no"}
        options={[
          { label: "Inactive", value: "no" },
          { label: "Active", value: "yes" },
        ]}
      />
    </>
  );
}
function CompanyFields({ c }: { c?: Company }) {
  return (
    <>
      <Field label="Company name" name="name" value={c?.company_name} />

      <Field label="Address" name="address" value={c?.address} />

      <Field
        label="Contact email"
        name="email"
        type="email"
        value={c?.contact_email}
      />
      <Field label="Contact number" name="phone" value={c?.contact_no ?? ""} />
    </>
  );
}
function StaffFields({ school }: { school: boolean }) {
  return (
    <>
      <Field
        label="Supervisor role"
        name="role"
        options={[
          ...(school
            ? [{ value: "company", label: "Company Supervisor" }]
            : []),
          { value: "supervisor", label: "Intern Supervisor" },
        ]}
      />
      <Field label="First name" name="firstName" />
      <Field label="Last name" name="lastName" />
      <Field label="Email address" name="email" type="email" />
      <Field label="Contact number" name="phone" />
      <Field label="Position" name="position" />
      <Field label="Department" name="department" />
    </>
  );
}
function Supervisor({
  d,
  id,
  current,
}: {
  d: Partners;
  id: number;
  current?: number | null;
}) {
  const choices = d.staff
    .filter(
      (s) => s.company_id === id && s.available && s.user_role === "supervisor",
    )
    .map((s) => ({
      value: String(s.staff_id),
      label: s.first_name + " " + s.last_name,
    }));
  return (
    <>
      <Field
        label="Intern Supervisor"
        name="supervisorId"
        value={current ?? ""}
        options={choices}
      />
      {!choices.length && (
        <p role="alert">
          No active Intern Supervisor is available for this company.
        </p>
      )}
    </>
  );
}
function PostingFields({ d, id }: { d: Partners; id: number }) {
  return (
    <>
      <Field label="Posting title" name="title" />
      <Field label="Description" name="description" />
      <Field label="Location" name="location" />
      <Field
        label="Work mode"
        name="mode"
        options={[
          { value: "onsite", label: "On-site" },
          { value: "remote", label: "Remote" },
          { value: "hybrid", label: "Hybrid" },
        ]}
      />
      <Field label="Slots" name="slots" type="number" min={1} max={10000} />
      <Field
        label="Required hours"
        name="hours"
        type="number"
        min={1}
        max={10000}
      />
      <Field label="Qualifications" name="qualifications" />
      <Field label="Skills" name="skills" />
      <Field label="Responsibilities" name="responsibilities" />
      <Supervisor d={d} id={id} />
      <fieldset>
        <legend>Eligible programs</legend>
        {d.programs.map((p) => (
          <label className="field" key={p.program_code}>
            <input type="checkbox" name="programCodes" value={p.program_code} />
            {p.program_name} ({p.program_code})
          </label>
        ))}
        {!d.programs.length && <p>No programs registered.</p>}
      </fieldset>
      <Field label="Application deadline" name="deadline" type="date" />
    </>
  );
}
export function ConnectedPartners({
  token,
  school,
}: {
  token: string;
  school: boolean;
}) {
  const path = usePathname(),
    router = useRouter(),
    params = useSearchParams();
  const [data, setData] = useState<Partners | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState({ action: "", text: "" });
  const receipt = useRef({ body: "", id: "" });
  useEffect(() => {
    const ctrl = new AbortController();
    fetch("/api/partners", {
      headers: { Authorization: "Bearer " + token },
      cache: "no-store",
      redirect: "error",
      signal: ctrl.signal,
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const rows = partnerData.parse(await r.json());
        if (school !== (rows.own === null)) throw Error();
        if (!ctrl.signal.aborted) setData(rows);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setFailed(true);
      });
    return () => ctrl.abort();
  }, [token, school]);
  if (failed)
    return (
      <section className="panel">
        <p role="alert">Partner records are unavailable.</p>
        <button
          className="secondary-action"
          onClick={() => window.location.reload()}
        >
          Retry
        </button>
      </section>
    );
  if (!data) return <p role="status">Loading industry partners...</p>;
  const d = data;
  const directory = path === base || path === "/dashboard";
  const companyId = directory
    ? d.own
    : path.startsWith(base + "/")
      ? Number(path.split("/")[3])
      : Number(params.get("company") ?? d.own);
  const c = d.companies.find((x) => x.company_id === companyId);
  const missing = (
    <>
      <Back href={base}>Industry Partners</Back>
      <PageHeader title="Record unavailable" />
    </>
  );
  async function submit(
    event: FormEvent<HTMLFormElement>,
    action: string,
    ref: object,
  ) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const save =
      d.writes &&
      (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") ===
        "save";
    const fields: Record<string, unknown> = Object.fromEntries(form);
    if (form.has("active")) fields.active = form.get("active") === "yes";
    if (action === "posting.assign" || action === "posting.create")
      fields.supervisorId = Number(form.get("supervisorId"));
    if (action === "posting.create")
      fields.programCodes = form.getAll("programCodes");
    if (action === "posting.create") {
      fields.slots = Number(fields.slots);
      fields.hours = Number(fields.hours);
    }
    const command = { type: action, ...ref, ...fields };
    const body = JSON.stringify(command);
    if (receipt.current.body !== body)
      receipt.current = { body, id: crypto.randomUUID() };
    setBusy(true);
    setNotice({ action, text: "" });
    try {
      const r = await fetch("/api/partners", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        cache: "no-store",
        redirect: "error",
        body: JSON.stringify({ command, requestId: receipt.current.id, save }),
      });
      const result = await r.json();
      if (!r.ok) {
        setNotice({
          action,
          text: result.message || "Access denied or request unavailable.",
        });
        return;
      }
      if (save && result.saved === true && Number.isSafeInteger(result.id)) {
        if (action === "company.create") router.replace(companyUrl(result.id));
        else if (action === "staff.create" || action === "company.edit")
          router.replace(companyUrl(Number(companyId)));
        else if (action === "posting.create") router.replace(jobUrl(result.id));
        else window.location.reload();
        return;
      }
      if (!save && result.saved === false && result.fieldsValid === true) {
        setNotice({ action, text: "Checks passed. Nothing saved." });
        return;
      }
      throw Error();
    } catch {
      setNotice({
        action,
        text: save
          ? "Save could not be confirmed. Retry the same request."
          : "Validation unavailable. Nothing saved.",
      });
    } finally {
      setBusy(false);
    }
  }
  function form(
    action: string,
    label: string,
    ref: object,
    fields?: ReactNode,
  ) {
    return (
      <form
        className="panel functional-form"
        onChange={() => setNotice({ action, text: "" })}
        onSubmit={(e) => submit(e, action, ref)}
      >
        {fields && (
          <fieldset
            disabled={busy}
            className="form-grid"
            style={{ border: 0, padding: 0 }}
          >
            {fields}
          </fieldset>
        )}
        {notice.action === action && <p role="status">{notice.text}</p>}
        <div className="action-bar">
          <button
            disabled={busy}
            className={d.writes ? "secondary-action" : "primary-action"}
          >
            Validate{" "}
            {
              (
                {
                  "company.create": "company",
                  "staff.create": "supervisor",
                  "posting.create": "posting",
                  "posting.approve": "approval",
                  "posting.reject": "rejection",
                  "posting.activate": "activation",
                  "posting.deactivate": "deactivation",
                  "posting.assign": "assignment",
                  "agreement.edit": "agreement",
                  "company.edit": "company changes",
                } as Record<string, string>
              )[action]
            }
          </button>
          {d.writes && (
            <button value="save" disabled={busy} className="primary-action">
              {label}
            </button>
          )}
        </div>
      </form>
    );
  }
  const search = (
    <label className="field">
      Search
      <input
        type="search"
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
      />
    </label>
  );
  const match = (s: string) =>
    s.toLowerCase().includes(filter.trim().toLowerCase());
  const mode = d.writes
    ? "Use an @example.test address for new registrations."
    : "Read-only access. You can check entries without saving.";
  if (school && directory) {
    const rows = d.companies.filter((x) =>
      match(x.company_name + " " + x.contact_email),
    );
    return (
      <>
        <PageHeader title="Industry Partners" description={mode}>
          <Link href={base + "/create"} className="primary-action">
            Add company
          </Link>
        </PageHeader>
        {search}
        <Table
          headers={["Company", "Contact email", "MOA end", "Partnership"]}
          rows={rows.map((x) => [
            <Link key={x.company_id} href={companyUrl(x.company_id)}>
              {x.company_name}
            </Link>,
            x.contact_email,
            x.moa_end,
            <Status key="moa">
              {x.partnership_status ?? moa(x, d.today)}
            </Status>,
          ])}
          empty="No matching partners."
        />
      </>
    );
  }
  if (school && path === base + "/create")
    return (
      <>
        <Back href={base}>Industry Partners</Back>
        <PageHeader title="Register company" description={mode} />
        {form(
          "company.create",
          "Register company",
          {},
          <>
            <CompanyFields />
            <Agreement />
          </>,
        )}
      </>
    );
  if (path === jobs) {
    const rows = d.postings.filter((p) => match(p.title));
    return (
      <>
        <PageHeader
          title="Internship Postings"
          description="Review postings, deadlines and available slots."
        >
          <Link className="secondary-action" href={base}>
            View partners
          </Link>
        </PageHeader>
        {search}
        <Table
          headers={["Posting", "Company", "Available slots", "Status"]}
          rows={rows.map((p) => [
            <Link key={p.opportunity_id} href={jobUrl(p.opportunity_id)}>
              {p.title}
            </Link>,
            d.companies.find((x) => x.company_id === p.company_id)
              ?.company_name,
            p.available_slots,
            p.opp_status.replaceAll("_", " "),
          ])}
          empty="No matching postings."
        />
      </>
    );
  }
  if (path.startsWith(jobs + "/") && path !== jobs + "/create") {
    const p = d.postings.find((x) => jobUrl(x.opportunity_id) === path);
    const partner = d.companies.find((x) => x.company_id === p?.company_id);
    if (!p || !partner) return missing;
    const people = d.staff.filter(
      (s) => s.company_id === p.company_id && s.user_role === "supervisor",
    );
    const ref = {
      companyId: p.company_id,
      postingId: p.opportunity_id,
      version: p.updated_at,
    };
    const decide = school
      ? p.opp_status === "pending_coordinator"
      : p.opp_status === "pending_company";
    return (
      <>
        <Back href={jobs}>Internship Postings</Back>
        <PageHeader
          title={p.title}
          description={
            partner.company_name + " / " + p.opp_status.replaceAll("_", " ")
          }
        />
        <section className="panel">
          <h2>Posting details</h2>
          <p>
            {p.available_slots} of {p.slots} slots available ({p.accepted_count}{" "}
            accepted)
          </p>
          <p>
            Eligible programs - {p.program_codes?.join(", ") || "All programs"}
          </p>
          <p>Deadline - {p.application_deadline ?? "Unspecified"}</p>
          <p>MOA status - {partner.moa_status ?? moa(partner, d.today)}</p>
          <p>
            Assigned Intern Supervisor -{" "}
            {people
              .filter((s) => p.supervisor_id === s.staff_id)
              .map((s) => s.first_name + " " + s.last_name)
              .join(", ") || "None"}
          </p>
        </section>
        {p.updated_at ? (
          <>
            <h2>Intern Supervisor assignment</h2>
            {form(
              "posting.assign",
              "Save assignment",
              ref,
              <Supervisor d={d} id={p.company_id} current={p.supervisor_id} />,
            )}
            {decide && (
              <>
                {form("posting.approve", "Approve posting", ref)}
                {school &&
                  form(
                    "posting.reject",
                    "Reject posting",
                    ref,
                    <Field label="Rejection remarks" name="remarks" />,
                  )}
              </>
            )}
            {["approved", "deactivated"].includes(p.opp_status) &&
              form("posting.activate", "Activate posting", ref)}
            {["approved", "active", "filled"].includes(p.opp_status) &&
              form("posting.deactivate", "Deactivate posting", ref)}
          </>
        ) : (
          <p>{mode}</p>
        )}
      </>
    );
  }
  if (!c) return missing;
  const url = companyUrl(c.company_id),
    ref = { companyId: c.company_id, version: companyVersion(c) };
  if (path === jobs + "/create")
    return school ? (
      missing
    ) : (
      <>
        <Back href={url}>{c.company_name}</Back>
        <PageHeader title="Create internship posting" description={mode} />
        {form(
          "posting.create",
          "Create posting",
          { companyId: c.company_id },
          <PostingFields d={d} id={c.company_id} />,
        )}
      </>
    );
  if (path === url + "/supervisors/create")
    return (
      <>
        <Back href={url}>{c.company_name}</Back>
        <PageHeader
          title="Register supervisor"
          description={"Accounts start pending activation. " + mode}
        />
        {form(
          "staff.create",
          "Register supervisor",
          { companyId: c.company_id },
          <StaffFields school={school} />,
        )}
      </>
    );
  if (path === url + "/edit")
    return (
      <>
        <Back href={url}>{c.company_name}</Back>
        <PageHeader title="Edit company" />
        {form("company.edit", "Save company", ref, <CompanyFields c={c} />)}
      </>
    );
  if (!directory && path !== url) return missing;
  const staff = d.staff.filter((s) => s.company_id === c.company_id);
  const postings = d.postings.filter((p) => p.company_id === c.company_id);
  return (
    <>
      {school && <Back href={base}>Industry Partners</Back>}
      <PageHeader title={c.company_name} description={c.address}>
        {
          <Link href={url + "/edit"} className="secondary-action">
            Edit company
          </Link>
        }
      </PageHeader>
      <section className="panel">
        <h2>Partnership</h2>
        <p>
          {c.contact_email} {c.contact_no}
        </p>
        <p>
          MOA from {c.moa_start} to {c.moa_end}
        </p>
        <Status>{c.moa_status ?? moa(c, d.today)}</Status>
      </section>
      {school &&
        form("agreement.edit", "Update agreement", ref, <Agreement c={c} />)}
      <section id="supervisors">
        <PageHeader title="Supervisors">
          <Link className="primary-action" href={url + "/supervisors/create"}>
            Add supervisor
          </Link>
        </PageHeader>
        <Table
          headers={["Name", "Role", "Position", "Department", "Status"]}
          rows={staff.map((s) => [
            s.first_name + " " + s.last_name,
            s.user_role === "company"
              ? "Company Supervisor"
              : "Intern Supervisor",
            s.company_position,
            s.company_department,
            s.account_status,
          ])}
          empty="No supervisors registered."
        />
      </section>
      <PageHeader title="Internship Postings">
        {!school && (
          <Link
            className="secondary-action"
            href={jobs + "/create?company=" + c.company_id}
          >
            Add posting
          </Link>
        )}
      </PageHeader>
      <Table
        headers={["Title", "Available slots", "Status"]}
        rows={postings.map((p) => [
          <Link key={p.opportunity_id} href={jobUrl(p.opportunity_id)}>
            {p.title}
          </Link>,
          p.available_slots,
          p.opp_status.replaceAll("_", " "),
        ])}
        empty="No postings registered."
      />
    </>
  );
}
