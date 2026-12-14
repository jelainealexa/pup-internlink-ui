"use client";
import Link from "next/link";
import { PageHeader, Status, useFilters, HoursMeter } from "../components/ui";
import type { Student } from "../lib/domain";
import {
  companyFor,
  hours,
  nameOf,
  opportunityFor,
  placementsForStudent,
  studentStatus,
} from "../lib/rules";
import { RequirementChecklist } from "./Requirements";
import { accountName, useData } from "./shared";

const sections = [
  ["overview", "Overview"],
  ["requirements", "Requirements"],
  ["placement", "Placement history"],
  ["records", "Records"],
] as const;

export function StudentProfile({ student }: { student: Student }) {
  const { db } = useData();
  const filters = useFilters();
  const selected =
    sections.find(([key]) => key === filters.value("section"))?.[0] ??
    "overview";
  const placements = placementsForStudent(db, student.id);
  const current =
    placements.find((placement) => placement.status === "Ongoing") ??
    placements[0];
  const progress = current ? hours(db, current.id) : undefined;
  const applications = db.applications.filter(
    (application) => application.studentId === student.id,
  );
  const evaluations = db.evaluations.filter((evaluation) =>
    placements.some((placement) => placement.id === evaluation.placementId),
  );
  const adviser = db.faculty.find(
    (record) => record.id === (current?.adviserId ?? student.adviserId),
  );

  return (
    <div className="personal-profile">
      <PageHeader
        title={nameOf(student)}
        description={`${student.studentNumber} / ${student.program} / ${student.yearLevel} / ${student.section}`}
      >
        <span>
          Placement Status <Status>{studentStatus(db, student.id)}</Status>
        </span>
      </PageHeader>
      <nav className="section-switcher" aria-label="Profile sections">
        {sections.map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={selected === key}
            onClick={() =>
              filters.set("section", key === "overview" ? "" : key)
            }
          >
            {label}
          </button>
        ))}
      </nav>
      {selected === "overview" && (
        <section
          className="profile-overview"
          aria-labelledby="student-placement-title"
        >
          <div className="panel">
            <h2 id="student-placement-title">Placement progress</h2>
            {current && progress ? (
              <>
                <p className="profile-position">
                  {opportunityFor(db, current).title}
                  <small>{companyFor(db, current).name}</small>
                </p>
                <HoursMeter
                  approved={progress.reviewed}
                  required={current.requiredHours}
                />
                <p className="editorial-muted">
                  {progress.submitted} rendered hours · {progress.remaining}{" "}
                  approved hours remaining
                </p>
                <div className="profile-actions">
                  <Link
                    className="accent-action"
                    href={`/dashboard/progress/${current.id}`}
                  >
                    View placement progress
                  </Link>
                  <Link href={`/dashboard/attendance?placement=${current.id}`}>
                    Attendance records
                  </Link>
                </div>
              </>
            ) : (
              <p className="editorial-muted">
                Your placement will appear here when it is assigned.
              </p>
            )}
          </div>
          <div className="panel">
            <h2>Academic and contact details</h2>
            <dl className="profile-facts">
              <div>
                <dt>Academic year</dt>
                <dd>{student.academicYear}</dd>
              </div>
              <div>
                <dt>Profile completion</dt>
                <dd>
                  {Math.round(
                    ([
                      student.studentNumber,
                      student.firstName,
                      student.lastName,
                      student.email,
                      student.program,
                      student.yearLevel,
                      student.section,
                      student.academicYear,
                    ].filter((value) => value.trim()).length /
                      8) *
                      100,
                  )}
                  %
                </dd>
              </div>
              <div>
                <dt>Contact</dt>
                <dd>{student.email}</dd>
              </div>
              {adviser && (
                <div>
                  <dt>Faculty adviser</dt>
                  <dd>{accountName(db, adviser.accountId)}</dd>
                </div>
              )}
            </dl>
            <div className="profile-links">
              <Link href="/dashboard/settings">Account settings</Link>
            </div>
          </div>
        </section>
      )}
      {selected === "requirements" && (
        <section>
          <h2>Requirement checklist</h2>
          <RequirementChecklist studentId={student.id} compact />
          <Link href="/dashboard/requirements">Open requirements by phase</Link>
        </section>
      )}
      {selected === "placement" && (
        <section>
          <h2>Placement history</h2>
          <ul className="editorial-list">
            {placements.map((placement) => (
              <li key={placement.id}>
                <span>
                  <strong>{opportunityFor(db, placement).title}</strong>
                  <small>{companyFor(db, placement).name}</small>
                </span>
                <Status>{placement.status}</Status>
                <Link href={`/dashboard/placements/${placement.id}`}>
                  Open placement
                </Link>
              </li>
            ))}
          </ul>
          {!placements.length && (
            <p className="editorial-muted">No placements have been recorded.</p>
          )}
        </section>
      )}
      {selected === "records" && (
        <div className="student-task-layout">
          <section>
            <h2>Applications</h2>
            <ul className="editorial-list">
              {applications.map((application) => (
                <li key={application.id}>
                  <span>
                    <strong>
                      {db.opportunities.find(
                        (posting) => posting.id === application.opportunityId,
                      )?.title ?? "Application"}
                    </strong>
                    <small>{application.submittedAt.slice(0, 10)}</small>
                  </span>
                  <Status>{application.status}</Status>
                  <Link href={`/dashboard/applications/${application.id}`}>
                    Open application
                  </Link>
                </li>
              ))}
            </ul>
            {!applications.length && (
              <p className="editorial-muted">No applications submitted.</p>
            )}
          </section>
          <section>
            <h2>Evaluations</h2>
            <ul className="editorial-list">
              {evaluations.map((evaluation) => (
                <li key={evaluation.id}>
                  <span>
                    <strong>{accountName(db, evaluation.evaluatorId)}</strong>
                    <small>Placement evaluation</small>
                  </span>
                  <Status>{evaluation.status}</Status>
                  <Link href={`/dashboard/evaluations/${evaluation.id}`}>
                    Open evaluation
                  </Link>
                </li>
              ))}
            </ul>
            {!evaluations.length && (
              <p className="editorial-muted">No evaluations assigned.</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
