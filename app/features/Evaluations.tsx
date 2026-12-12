"use client";
import Link from "next/link";
import {
  adviserGradeOptions,
  evaluationResult,
  parseAdviserGrade,
} from "../lib/grades";
import {
  Back,
  Details,
  Field,
  Filter,
  Filters,
  PageHeader,
  Status,
  RecordState,
  SaveForm,
  Search,
  Table,
  number,
  options,
  text,
  useFilters,
} from "../components/ui";
import {
  applicationFor,
  companyFor,
  get,
  nameOf,
  studentFor,
} from "../lib/rules";
import {
  FeatureProps,
  accountName,
  matches,
  searchMatches,
  useData,
  useYear,
} from "./shared";

export function Evaluations({ id }: FeatureProps) {
  const { db, account, mutate, setNotice } = useData();
  const filters = useFilters(),
    year = useYear();
  const adviser = account.role === "Faculty Adviser";
  if (id) {
    const e = db.evaluations.find((e) => e.id === id);
    if (!e) return <RecordState />;
    const p = get(db.placements, e.placementId),
      student = studentFor(db, p),
      evaluator = get(db.accounts, e.evaluatorId);
    return (
      <>
        <Back href={`/dashboard/evaluations?placement=${p.id}`}>
          Placement evaluations
        </Back>
        <PageHeader
          title="Evaluation details"
          description={`${nameOf(student)} · ${evaluator.role} · ${e.status}`}
        />
        <section
          className="workflow-overview"
          aria-labelledby="assessment-title"
        >
          <h2 id="assessment-title">Assessment record</h2>
          <Status>{e.status}</Status>
          {e.grade !== undefined && (
            <p>
              <strong>{e.grade} / 100</strong> score
            </p>
          )}
          <p>
            {e.status === "Submitted"
              ? "Read-only submission"
              : p.status !== "Ongoing"
                ? "This placement is closed to new evaluations."
                : e.evaluatorId === account.id
                  ? "Your assessment is due for this placement."
                  : `Awaiting assessment from ${evaluator.name}.`}
          </p>
        </section>
        <Details
          items={[
            ["Evaluation ID", e.id],
            [
              "Student",
              <Link href={`/dashboard/students/${student.id}`} key={1020}>
                {nameOf(student)}
              </Link>,
            ],
            [
              "Placement",
              <Link href={`/dashboard/placements/${p.id}`} key={1110}>
                {p.id}
              </Link>,
            ],
            ["Company", companyFor(db, p).name],
            ["Evaluator", evaluator.name],
            ["Evaluator role", evaluator.role],
            [
              "Evaluation date",
              e.evaluationDate ??
                e.submittedAt?.slice(0, 10) ??
                "Not submitted",
            ],
            [
              "Submission date",
              e.submittedAt ? new Date(e.submittedAt).toLocaleString() : "—",
            ],
            [
              adviser || e.gradeScale === "PUP"
                ? "Grade"
                : "Demonstration score",
              evaluationResult(e, adviser) ?? "—",
            ],
            ["Comments", e.comments],
          ]}
        />
        <p className="scope-note">
          {adviser
            ? "Select a grade using the supplied grade scale."
            : e.gradeScale === "PUP"
              ? "The assigned Faculty Adviser recorded this grade."
              : "The company evaluation uses a 0–100 performance score."}{" "}
          Each placement has one evaluation per evaluator role.
        </p>
        {e.evaluatorId === account.id &&
        e.status === "Pending" &&
        p.status === "Ongoing" ? (
          <SaveForm
            revision={db.revision}
            submit="Submit Evaluation"
            save={async (data, revision) => {
              await mutate(
                {
                  type: "evaluation.submit",
                  id: e.id,
                  grade: adviser
                    ? parseAdviserGrade(text(data, "grade"))
                    : number(data, "grade"),
                  ...(adviser ? { gradeScale: "PUP" as const } : {}),
                  comments: text(data, "comments"),
                  evaluationDate: text(data, "evaluationDate"),
                },
                undefined,
                revision,
              );
              setNotice("Assigned evaluation saved.");
            }}
          >
            <div className="form-grid">
              <Field
                label="Evaluation date"
                name="evaluationDate"
                type="date"
                value={new Date().toISOString().slice(0, 10)}
                min={p.startDate}
                max={new Date().toISOString().slice(0, 10)}
              />
              {adviser ? (
                <Field
                  label="Grade"
                  name="grade"
                  options={adviserGradeOptions}
                />
              ) : (
                <Field
                  label="Demonstration score (0–100)"
                  name="grade"
                  type="number"
                  min={0}
                  max={100}
                  step={0.01}
                />
              )}
              <Field
                label="Evaluation comments"
                name="comments"
                type="textarea"
              />
            </div>
          </SaveForm>
        ) : (
          <p>
            {e.status === "Submitted"
              ? "This obligation has been submitted and cannot be submitted again."
              : "Only the assigned active Faculty Adviser or Internship Supervisor may submit this evaluation for an ongoing placement."}
          </p>
        )}
        <h2>Placement evaluation obligations</h2>
        <Table
          headers={["Evaluator", "Role", "Status", "Actions"]}
          rows={db.evaluations
            .filter((x) => x.placementId === p.id)
            .map((x) => [
              accountName(db, x.evaluatorId),
              get(db.accounts, x.evaluatorId).role,
              <Status key="status">{x.status}</Status>,
              <Link href={`/dashboard/evaluations/${x.id}`} key={2636}>
                Open obligation
              </Link>,
            ])}
        />
      </>
    );
  }
  const feedbackPlacements = db.placements.filter(
    (p) =>
      p.status !== "Terminated" &&
      p.academicYear === year &&
      matches(filters.value("placement"), p.id),
  );
  const feedback = (db.studentFeedback ?? []).filter((entry) =>
    feedbackPlacements.some((p) => p.id === entry.placementId),
  );
  const rows = db.evaluations.filter((e) => {
    const p = get(db.placements, e.placementId);
    return (
      p.academicYear === year &&
      matches(filters.value("student"), applicationFor(db, p).studentId) &&
      matches(filters.value("placement"), p.id) &&
      matches(filters.value("placementStatus"), p.status) &&
      matches(filters.value("status"), e.status) &&
      matches(filters.value("role"), get(db.accounts, e.evaluatorId).role) &&
      matches(filters.value("evaluator"), e.evaluatorId) &&
      searchMatches(
        filters.value("q"),
        nameOf(studentFor(db, p)),
        accountName(db, e.evaluatorId),
        p.id,
      )
    );
  });
  return (
    <>
      <PageHeader
        title={
          account.role === "Student"
            ? "Internship Evaluation"
            : "Student Evaluation"
        }
        description={`${rows.length} individual obligations · ${year}`}
      />
      {account.role === "Student" && (
        <section>
          <h2>My Evaluations</h2>
          {feedbackPlacements.length ? (
            <SaveForm
              revision={db.revision}
              submit="Submit Evaluation Feedback"
              save={async (data, revision) => {
                await mutate(
                  {
                    type: "evaluation.student",
                    placementId: text(data, "placementId"),
                    target: text(data, "target") as
                      "Faculty Adviser" | "Host Training Establishment",
                    comments: text(data, "comments"),
                  },
                  undefined,
                  revision,
                );
                setNotice("Evaluation feedback submitted.");
              }}
            >
              <Field
                label="Placement"
                name="placementId"
                value={
                  feedbackPlacements.length === 1
                    ? feedbackPlacements[0].id
                    : undefined
                }
                options={feedbackPlacements.map((p) => ({
                  value: p.id,
                  label: `${companyFor(db, p).name} · ${p.id}`,
                }))}
              />
              <Field
                label="Evaluate"
                name="target"
                options={options([
                  "Faculty Adviser",
                  "Host Training Establishment",
                ])}
              />
              <Field label="Feedback" name="comments" type="textarea" />
            </SaveForm>
          ) : (
            <p>Feedback is available once you have a placement.</p>
          )}
          {feedback.length > 0 && (
            <Table
              headers={["Placement", "Recipient", "Submitted", "Feedback"]}
              rows={feedback.map((entry) => [
                entry.placementId,
                entry.target,
                entry.submittedAt.slice(0, 10),
                entry.comments,
              ])}
            />
          )}
          <h2>Supervisor Evaluations</h2>
          <p>Grades are available after your placement is completed.</p>
        </section>
      )}
      <Filters count={rows.length}>
        <Search placeholder="Student, placement or evaluator" />
        <Filter
          name="placementStatus"
          label="Placement status"
          choices={options(["Ongoing", "Completed", "Terminated"])}
        />
        <Filter
          name="status"
          label="Evaluation status"
          choices={options(["Pending", "Submitted"])}
        />
        <Filter
          name="role"
          label="Evaluator role"
          choices={options(["Faculty Adviser", "Intern Supervisor"])}
        />
        <Filter
          name="evaluator"
          label="Assigned evaluator"
          choices={db.accounts
            .filter((a) =>
              ["Faculty Adviser", "Intern Supervisor"].includes(a.role),
            )
            .map((a) => ({ value: a.id, label: a.name }))}
        />
        <Filter
          name="student"
          label="Student"
          choices={db.students.map((s) => ({ value: s.id, label: nameOf(s) }))}
        />
      </Filters>
      <Table
        headers={[
          "Evaluation",
          "Student",
          "Company",
          "Placement",
          "Evaluator",
          "Date",
          adviser ? "Grade" : "Evaluation result",
          "Status",
          "Actions",
        ]}
        rows={rows.map((e) => {
          const p = get(db.placements, e.placementId);
          return [
            e.id,
            nameOf(studentFor(db, p)),
            companyFor(db, p).name,
            p.id,
            `${accountName(db, e.evaluatorId)} (${get(db.accounts, e.evaluatorId).role})`,
            e.evaluationDate ?? e.submittedAt?.slice(0, 10) ?? "—",
            evaluationResult(e, adviser) ?? "—",
            e.status,
            <Link href={`/dashboard/evaluations/${e.id}`} key={4397}>
              Open evaluation
            </Link>,
          ];
        })}
      />
    </>
  );
}
