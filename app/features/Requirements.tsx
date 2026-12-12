"use client";
import Link from "next/link";
import { WorkflowHandoff } from "../components/WorkflowHandoff";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ActionButton,
  Back,
  Details,
  Field,
  Filter,
  Filters,
  PageHeader,
  RecordState,
  SaveForm,
  Search,
  Table,
  Status,
  options,
  text,
  useFilters,
} from "../components/ui";
import {
  canReviewStudent,
  get,
  latestSubmission,
  missingRequirements,
  nameOf,
} from "../lib/rules";
import {
  FeatureProps,
  accountName,
  matches,
  searchMatches,
  useData,
  useYear,
} from "./shared";

export function RequirementChecklist({
  studentId,
  phase,
  compact = false,
}: {
  studentId: string;
  phase?: string;
  compact?: boolean;
}) {
  const { db, account } = useData();
  const definitions = db.requirements.filter(
    (r) => !phase || (r.phase ?? "Before Internship") === phase,
  );
  const mandatory = definitions.filter((r) => r.classification === "Mandatory");
  const latest = definitions.map((requirement) =>
    latestSubmission(db, studentId, requirement.id),
  );
  if (compact) {
    const approved = mandatory.filter(
      (requirement) =>
        latestSubmission(db, studentId, requirement.id)?.status === "Approved",
    ).length;
    const renderRows = (group: typeof definitions) => (
      <ul className="editorial-list">
        {group.map((requirement) => {
          const attempt = latestSubmission(db, studentId, requirement.id);
          return (
            <li key={requirement.id}>
              <span>
                <strong>{requirement.name}</strong>
                <small>{requirement.phase ?? "Before Internship"}</small>
              </span>
              <Status>{attempt?.status ?? "Not Submitted"}</Status>
              {attempt && (
                <Link
                  href={`/dashboard/requirements/submissions/${attempt.id}`}
                >
                  Open submission
                </Link>
              )}
              {(!attempt || attempt.status === "Rejected") && (
                <Link
                  href={`/dashboard/requirements/submissions/create?student=${studentId}&requirement=${requirement.id}`}
                >
                  {attempt ? "Resubmit" : "Submit document"}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    );
    const optional = definitions.filter(
      (requirement) => requirement.classification === "Optional",
    );
    return (
      <div className="requirements-workspace">
        <div className="compliance-summary panel">
          <span>Mandatory documents approved</span>
          <strong>
            {approved} / {mandatory.length}
          </strong>
          {mandatory.length > 0 && (
            <progress
              max={mandatory.length}
              value={approved}
              aria-label="Mandatory documents approved"
            />
          )}
        </div>
        {mandatory.length ? (
          renderRows(mandatory)
        ) : (
          <p className="editorial-muted">
            No mandatory documents for this phase.
          </p>
        )}
        {optional.length > 0 && (
          <details className="editorial-disclosure">
            <summary>Optional documents ({optional.length})</summary>
            {renderRows(optional)}
          </details>
        )}
      </div>
    );
  }
  return (
    <>
      <dl
        className="workflow-overview stat-row"
        aria-label="Checklist progress"
      >
        <div>
          <dt>Not submitted</dt>
          <dd>{latest.filter((entry) => !entry).length}</dd>
        </div>
        <div>
          <dt>Awaiting verification</dt>
          <dd>
            {latest.filter((entry) => entry?.status === "Pending").length}
          </dd>
        </div>
        <div>
          <dt>Approved</dt>
          <dd>
            {latest.filter((entry) => entry?.status === "Approved").length}
          </dd>
        </div>
        <div>
          <dt>Returned for correction</dt>
          <dd>
            {latest.filter((entry) => entry?.status === "Rejected").length}
          </dd>
        </div>
      </dl>
      <p>
        {missingRequirements(db, studentId).length
          ? `${missingRequirements(db, studentId).length} mandatory requirement(s) still need approval.`
          : "All Before Internship mandatory requirements are approved."}
      </p>
      <p>
        Mandatory requirement completion
        {phase ? ` / ${phase}` : " across phases"}:{" "}
        {
          mandatory.filter(
            (r) => latestSubmission(db, studentId, r.id)?.status === "Approved",
          ).length
        }{" "}
        / {mandatory.length}. During and After requirements do not gate initial
        placement.
      </p>
      <Table
        headers={[
          "Requirement",
          "Classification",
          "Internship phase",
          "Latest status",
          "Submission date",
          "Reviewer / Remarks",
          "Actions",
        ]}
        rows={definitions.map((r) => {
          const s = latestSubmission(db, studentId, r.id);
          return [
            r.name,
            r.classification,
            r.phase ?? "Before Internship",
            <Status key="status">{s?.status ?? "Not Submitted"}</Status>,
            s?.submittedAt.slice(0, 10) ?? "—",
            s ? (
              <>
                {accountName(db, s.reviewerId)}
                <br />
                {s.reason}
              </>
            ) : (
              "—"
            ),
            <div className="action-bar" key={1239}>
              {s && (
                <Link href={`/dashboard/requirements/submissions/${s.id}`}>
                  Open submission
                </Link>
              )}
              {["Coordinator", "Student"].includes(account.role) &&
                (!s || s.status === "Rejected") && (
                  <Link
                    href={`/dashboard/requirements/submissions/create?student=${studentId}&requirement=${r.id}`}
                  >
                    {s ? "Resubmit" : "Submit document"}
                  </Link>
                )}
            </div>,
          ];
        })}
      />
    </>
  );
}
export function AttachmentPreview({
  fileId,
  title = "Stored document",
}: {
  fileId: string;
  title?: string;
}) {
  const { service } = useData();
  const [preview, setPreview] = useState<{
      url: string;
      name: string;
      mime: string;
      content: string;
    } | null>(null),
    [error, setError] = useState("");
  useEffect(() => {
    let canceled = false;
    let url: string | undefined;
    void service
      .attachment(fileId)
      .then(async (file) => {
        url = URL.createObjectURL(file.blob);
        const content =
          file.mime === "text/plain" ? await file.blob.text() : "";
        if (!canceled)
          setPreview({ url, name: file.name, mime: file.mime, content });
        else URL.revokeObjectURL(url);
      })
      .catch((e) => {
        if (!canceled)
          setError(e instanceof Error ? e.message : "Attachment unavailable.");
      });
    return () => {
      canceled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [service, fileId]);
  if (error) return <p role="alert">{error}</p>;
  if (!preview) return <p role="status">Loading saved attachment…</p>;
  return (
    <section className="attachment-preview">
      <h2>{title}</h2>
      <a href={preview.url} download={preview.name} className="simple-action">
        Download {preview.name}
      </a>
      {preview.mime === "text/plain" ? (
        <pre>{preview.content}</pre>
      ) : preview.mime.startsWith("image/") ? (
        <Image
          src={preview.url}
          alt={`Submitted document: ${preview.name}`}
          width={600}
          height={600}
          unoptimized
          style={{ objectFit: "contain", maxWidth: "100%", height: "auto" }}
        />
      ) : (
        <iframe
          title={`PDF preview: ${preview.name}`}
          src={preview.url}
          sandbox=""
          className="document-frame"
        />
      )}
      <p>If the preview is unavailable, use Download.</p>
    </section>
  );
}
export function Requirements({ id, action }: FeatureProps) {
  const { db, account, mutate, setNotice } = useData();
  const router = useRouter(),
    filters = useFilters(),
    year = useYear();
  const coordinator = account.role === "Coordinator";
  const [approvalRemarks, setApprovalRemarks] = useState("");
  const phase =
    filters.value("phase") ||
    (account.role === "Student" ? "Before Internship" : "");
  const phases = [
    ...(account.role === "Student" ? [] : [""]),
    "Before Internship",
    "During Internship",
    "After Internship",
  ];
  const studentId =
    account.role === "Student"
      ? (db.students.find((s) => s.accountId === account.id)?.id ?? "")
      : filters.value("student");
  if (action === "submission-create") {
    if (!["Coordinator", "Student"].includes(account.role))
      return <RecordState title="Access denied" />;
    if (!db.requirements.length)
      return (
        <RecordState
          title="No requirements configured"
          message="Requirement definitions must be registered before a document can be submitted."
          back={
            coordinator
              ? "/dashboard/requirements/create"
              : "/dashboard/requirements"
          }
        />
      );
    if (!db.students.some((s) => get(db.accounts, s.accountId).active))
      return (
        <RecordState
          title="No active students"
          message="Register an active student before submitting a requirement."
          back={
            coordinator ? "/dashboard/students/create" : "/dashboard/students"
          }
        />
      );
    return (
      <>
        <Back
          href={`/dashboard/requirements?view=submissions${studentId ? `&student=${studentId}` : ""}`}
        >
          Requirement submissions
        </Back>
        <PageHeader
          title="Submit requirement"
          description="TXT, PDF, PNG or JPEG, up to 5 MB. Only missing or rejected requirements may be submitted again."
        />
        <SaveForm
          revision={db.revision}
          submit="Store and submit document"
          cancel="/dashboard/requirements?view=submissions"
          save={async (data, revision) => {
            const file = data.get("attachment") as File | null;
            if (!file || !file.size)
              throw new Error("Select a nonempty document.");
            const result = await mutate(
              {
                type: "submission.create",
                studentId: text(data, "studentId"),
                requirementId: text(data, "requirementId"),
                file: {
                  name: file.name,
                  mime: file.type,
                  size: file.size,
                  blob: file,
                },
              },
              undefined,
              revision,
            );
            setNotice("Document submitted.");
            router.push(`/dashboard/requirements/submissions/${result}`);
          }}
        >
          <div className="form-grid requirement-form-fields">
            <Field
              label="Student"
              name="studentId"
              value={studentId}
              options={db.students.map((s) => ({
                value: s.id,
                label: `${nameOf(s)} (${s.studentNumber})`,
              }))}
            />
            <Field
              label="Requirement"
              name="requirementId"
              value={filters.value("requirement")}
              options={db.requirements.map((r) => ({
                value: r.id,
                label: `${r.name} (${r.classification})`,
              }))}
            />
            <div className="field">
              <label htmlFor="submission-file">Document *</label>
              <input
                id="submission-file"
                name="attachment"
                type="file"
                accept=".txt,.pdf,.png,.jpg,.jpeg"
                required
              />
            </div>
          </div>
        </SaveForm>
      </>
    );
  }
  if (action === "submission-detail") {
    const s = db.submissions.find((s) => s.id === id);
    if (!s) return <RecordState />;
    const student = get(db.students, s.studentId),
      requirement = get(db.requirements, s.requirementId);
    const isLatest =
      latestSubmission(db, s.studentId, s.requirementId)?.id === s.id;
    const mayReview =
      s.status === "Pending" &&
      isLatest &&
      canReviewStudent(db, account, student.id);
    return (
      <>
        <Back
          href={
            account.role === "Company Supervisor"
              ? "/dashboard/applications"
              : `/dashboard/requirements?view=submissions&student=${s.studentId}`
          }
        >
          {account.role === "Company Supervisor"
            ? "Applications"
            : "Student submissions"}
        </Back>
        <PageHeader
          title={requirement.name}
          description={`${nameOf(student)} · Attempt ${s.attempt} · ${s.status}`}
        />
        <Details
          items={[
            [
              "Student",
              <Link href={`/dashboard/students/${student.id}`} key={5750}>
                {nameOf(student)} — {student.studentNumber}
              </Link>,
            ],
            ["Submission ID", s.id],
            ["Submission status", s.status],
            ["Internship phase", requirement.phase ?? "Before Internship"],
            ["Submitted", new Date(s.submittedAt).toLocaleString()],
            ["Reviewer", accountName(db, s.reviewerId)],
            [
              "Reviewed",
              s.reviewedAt ? new Date(s.reviewedAt).toLocaleString() : "—",
            ],
            ["Remarks / Rejection reason", s.reason],
            [
              "Current attempt",
              isLatest ? "Yes" : "Historical attempt — retained",
            ],
          ]}
        />
        <WorkflowHandoff
          title={
            !isLatest
              ? "Historical attempt"
              : s.status === "Pending"
                ? "Document awaiting verification"
                : s.status === "Rejected"
                  ? "Correction requested"
                  : "Document verified"
          }
          action={
            mayReview
              ? { href: "#submission-decision", label: "Open review form" }
              : undefined
          }
        >
          {!isLatest
            ? "For the current decision, open the latest attempt in Student submissions."
            : s.status === "Pending"
              ? mayReview
                ? "Review the stored document and record its decision."
                : "A coordinator or an authorized faculty adviser will verify the document."
              : s.status === "Rejected"
                ? "Review the remarks before sending a replacement."
                : "This attempt has a saved approval decision."}
        </WorkflowHandoff>
        <AttachmentPreview key={s.fileId} fileId={s.fileId} />
        {mayReview && (
          <section id="submission-decision">
            <h2>Review submission</h2>
            <label className="field">
              Faculty approval remarks (optional)
              <textarea
                value={approvalRemarks}
                onChange={(e) => setApprovalRemarks(e.target.value)}
                maxLength={2000}
              />
            </label>
            <div className="action-bar">
              <ActionButton
                confirm="Approve this stored document? Your identity and review time will be recorded."
                action={async () => {
                  await mutate({
                    type: "submission.review",
                    id: s.id,
                    decision: "Approved",
                    reason: approvalRemarks,
                  });
                  setNotice("Submission approved.");
                }}
              >
                Approve submission
              </ActionButton>
            </div>
            <SaveForm
              revision={db.revision}
              submit="Reject submission"
              save={async (data, revision) => {
                await mutate(
                  {
                    type: "submission.review",
                    id: s.id,
                    decision: "Rejected",
                    reason: text(data, "reason"),
                  },
                  undefined,
                  revision,
                );
                setNotice("Submission rejected; reason retained.");
              }}
            >
              <Field label="Rejection reason" name="reason" type="textarea" />
            </SaveForm>
          </section>
        )}
        {s.status === "Rejected" &&
          isLatest &&
          ["Student", "Coordinator"].includes(account.role) && (
            <Link
              className="primary-action"
              href={`/dashboard/requirements/submissions/create?student=${s.studentId}&requirement=${s.requirementId}`}
            >
              Resubmit document
            </Link>
          )}
        <h2>Attempt history</h2>
        <Table
          headers={["Attempt", "Submitted", "Status", "Actions"]}
          rows={db.submissions
            .filter(
              (x) =>
                x.studentId === s.studentId &&
                x.requirementId === s.requirementId,
            )
            .sort((a, b) => b.attempt - a.attempt)
            .map((x) => [
              x.attempt,
              x.submittedAt.slice(0, 10),
              x.status,
              <Link
                href={`/dashboard/requirements/submissions/${x.id}`}
                key={7513}
              >
                Open attempt {x.attempt}
              </Link>,
            ])}
        />
      </>
    );
  }
  const definition = db.requirements.find((r) => r.id === id);
  if (action === "create" || action === "edit") {
    if (!coordinator) return <RecordState title="Access denied" />;
    if (action === "edit" && !definition) return <RecordState />;
    return (
      <>
        <Back href="/dashboard/requirements">Master requirements</Back>
        <PageHeader
          title={definition ? "Edit requirement" : "Add requirement"}
          description="Classification changes apply to eligibility for future placements. Existing placement obligations retain their creation-time requirement set."
        />
        <SaveForm
          revision={db.revision}
          submit="Save Requirement"
          cancel="/dashboard/requirements"
          save={async (data, revision) => {
            await mutate(
              {
                type: "requirement.save",
                id: definition?.id,
                input: {
                  name: text(data, "name"),
                  description: text(data, "description"),
                  classification: text(data, "classification") as
                    "Mandatory" | "Optional",
                  phase: text(data, "phase") as
                    | "Before Internship"
                    | "During Internship"
                    | "After Internship",
                },
              },
              undefined,
              revision,
            );
            setNotice("Requirement definition saved.");
            router.push("/dashboard/requirements");
          }}
        >
          <div className="form-grid requirement-form-fields">
            <Field
              label="Internship phase"
              name="phase"
              value={definition?.phase ?? "Before Internship"}
              options={options([
                "Before Internship",
                "During Internship",
                "After Internship",
              ])}
            />
            <Field
              label="Requirement name"
              name="name"
              value={definition?.name}
            />
            <Field
              label="Classification"
              name="classification"
              value={definition?.classification ?? "Mandatory"}
              options={options(["Mandatory", "Optional"])}
            />
            <Field
              label="Description"
              name="description"
              type="textarea"
              value={definition?.description}
            />
          </div>
        </SaveForm>
      </>
    );
  }
  const submissionsView =
    !coordinator ||
    filters.value("view") === "submissions" ||
    !!studentId ||
    !!filters.value("status");
  const query = filters.value("q");
  const submissions = db.submissions
    .filter(
      (s) =>
        (!phase || get(db.requirements, s.requirementId).phase === phase) &&
        get(db.students, s.studentId).academicYear === year &&
        (filters.value("attempt") !== "latest" ||
          latestSubmission(db, s.studentId, s.requirementId)?.id === s.id) &&
        (!studentId || s.studentId === studentId) &&
        searchMatches(
          query,
          nameOf(get(db.students, s.studentId)),
          get(db.students, s.studentId).studentNumber,
          get(db.requirements, s.requirementId).name,
        ) &&
        matches(filters.value("status"), s.status),
    )
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  return (
    <>
      <PageHeader
        title={account.role === "Student" ? "My requirements" : "Requirements"}
        description={
          account.role === "Student"
            ? "See what needs submitting, what is in review, and what is approved."
            : `Submission year ${year}`
        }
      >
        {coordinator && (
          <Link
            href="/dashboard/requirements/create"
            className="primary-action"
          >
            + Add Requirement
          </Link>
        )}
        {["Coordinator", "Student"].includes(account.role) && (
          <Link
            href={`/dashboard/requirements/submissions/create${studentId ? `?student=${studentId}` : ""}`}
            className="secondary-action"
          >
            Submit document
          </Link>
        )}
      </PageHeader>
      {account.role !== "Student" && (
        <div className="record-links">
          {coordinator && (
            <Link
              href="/dashboard/requirements"
              aria-current={!submissionsView ? "page" : undefined}
            >
              Master requirements
            </Link>
          )}
          <Link
            href="/dashboard/requirements?view=submissions"
            aria-current={submissionsView ? "page" : undefined}
          >
            Student submissions
          </Link>
          <Link href="/dashboard/requirements?view=submissions&status=Pending">
            Pending reviews
          </Link>
          <Link href="/dashboard/requirements?view=submissions&status=Rejected">
            Rejected submissions
          </Link>
        </div>
      )}
      <div
        className="section-switcher"
        role="tablist"
        aria-label="Internship requirement phase"
      >
        {phases.map((value, index) => (
          <button
            className="secondary-action"
            role="tab"
            tabIndex={phase === value ? 0 : -1}
            aria-selected={phase === value}
            key={value || "all"}
            onClick={() => filters.set("phase", value)}
            onKeyDown={(e) => {
              if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key))
                return;
              e.preventDefault();
              const next =
                e.key === "Home"
                  ? 0
                  : e.key === "End"
                    ? phases.length - 1
                    : (index +
                        (e.key === "ArrowRight" ? 1 : -1) +
                        phases.length) %
                      phases.length;
              filters.set("phase", phases[next]);
              e.currentTarget.parentElement
                ?.querySelectorAll<HTMLButtonElement>("button")
                [next]?.focus();
            }}
          >
            {value || "All phases"}
          </button>
        ))}
      </div>
      {studentId && db.students.some((s) => s.id === studentId) && (
        <section>
          {account.role !== "Student" && (
            <h2>{nameOf(get(db.students, studentId))}: checklist</h2>
          )}
          <RequirementChecklist
            studentId={studentId}
            phase={phase}
            compact={account.role === "Student"}
          />
        </section>
      )}
      {account.role === "Student" ? (
        <details className="editorial-disclosure">
          <summary>Submission history ({submissions.length})</summary>
          <ul className="editorial-list">
            {submissions.map((submission) => (
              <li key={submission.id}>
                <span>
                  <strong>
                    {get(db.requirements, submission.requirementId).name}
                  </strong>
                  <small>Attempt {submission.attempt}</small>
                </span>
                <Status>{submission.status}</Status>
                <Link
                  href={`/dashboard/requirements/submissions/${submission.id}`}
                >
                  View submission
                </Link>
              </li>
            ))}
          </ul>
          {!submissions.length && (
            <p className="editorial-muted">
              No submissions match this phase or filter.
            </p>
          )}
        </details>
      ) : (
        <>
          <Filters count={submissionsView ? submissions.length : undefined}>
            <Search placeholder="Student or requirement" />
            {submissionsView && (
              <Filter
                name="attempt"
                label="Submission attempts"
                choices={[{ value: "latest", label: "Latest per requirement" }]}
              />
            )}
            {submissionsView ? (
              <Filter
                name="status"
                label="Submission status"
                choices={options(["Pending", "Approved", "Rejected"])}
              />
            ) : (
              <Filter
                name="classification"
                label="Classification"
                choices={options(["Mandatory", "Optional"])}
              />
            )}
          </Filters>
          {submissionsView ? (
            <Table
              caption="Submission review queue"
              numeric={[3]}
              headers={[
                "Submission",
                "Student",
                "Requirement",
                "Attempt",
                "Date",
                "Status",
                "Reviewed by",
                "Actions",
              ]}
              rows={submissions.map((s) => [
                s.id,
                nameOf(get(db.students, s.studentId)),
                get(db.requirements, s.requirementId).name,
                s.attempt,
                s.submittedAt.slice(0, 10),
                <Status key="status">{s.status}</Status>,
                accountName(db, s.reviewerId),
                <Link
                  href={`/dashboard/requirements/submissions/${s.id}`}
                  key={11216}
                >
                  View submission
                </Link>,
              ])}
            />
          ) : (
            <Table
              headers={[
                "Requirement",
                "Description",
                "Classification",
                "Submissions",
                "Actions",
              ]}
              rows={db.requirements
                .filter(
                  (r) =>
                    searchMatches(query, r.name, r.description) &&
                    (!phase || r.phase === phase) &&
                    matches(filters.value("classification"), r.classification),
                )
                .map((r) => [
                  r.name,
                  r.description,
                  r.classification,
                  db.submissions.filter((s) => s.requirementId === r.id).length,
                  <Link
                    href={`/dashboard/requirements/${r.id}/edit`}
                    key={11651}
                  >
                    Edit requirement
                  </Link>,
                ])}
            />
          )}
        </>
      )}
    </>
  );
}
