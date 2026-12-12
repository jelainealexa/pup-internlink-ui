"use client";

import Link from "next/link";
import {
  ArrowRight,
  Briefcase,
  Check,
  ClipboardCheck,
  FileText,
  GraduationCap,
  MapPin,
} from "lucide-react";
import { PageHeader } from "../components/ui";
import {
  completionProblems,
  hoursCompletionApproved,
  missingWeeklyReport,
  companyFor,
  hours,
  latestSubmission,
  missingRequirements,
  opportunityFor,
  placementsForStudent,
  reviewState,
} from "../lib/rules";
import { useData } from "./shared";

const stages = [
  { label: "Preparation", Icon: ClipboardCheck },
  { label: "Application", Icon: FileText },
  { label: "Placement", Icon: MapPin },
  { label: "Internship", Icon: Briefcase },
  { label: "Completion", Icon: GraduationCap },
];

export function StudentJourney() {
  const { db, account, prefs } = useData();
  const student = db.students.find((record) => record.accountId === account.id);
  if (!student) return null;

  const year = prefs.academicYear;
  const placements = placementsForStudent(db, student.id).filter(
    (placement) =>
      placement.academicYear === year && placement.status !== "Terminated",
  );
  const ongoing = placements.find(
    (placement) => placement.status === "Ongoing",
  );
  const pendingApplication = db.applications.some(
    (application) =>
      application.studentId === student.id &&
      application.academicYear === year &&
      application.status === "Pending",
  );
  const awaitingPlacement = db.applications.some(
    (application) =>
      application.studentId === student.id &&
      application.academicYear === year &&
      application.status === "Accepted" &&
      !db.placements.some(
        (placement) => placement.applicationId === application.id,
      ),
  );
  const completed = placements.find(
    (placement) => placement.status === "Completed",
  );
  const placement =
    ongoing ??
    (!awaitingPlacement && !pendingApplication ? completed : undefined);
  const progress = placement ? hours(db, placement.id) : undefined;
  const today = new Date().toISOString().slice(0, 10);
  const started =
    ongoing &&
    (ongoing.startDate <= today ||
      progress?.submitted ||
      progress?.reviewed ||
      db.reports.some((report) => report.placementId === ongoing.id));
  const stage =
    placement?.status === "Completed"
      ? 4
      : started
        ? 3
        : ongoing || awaitingPlacement
          ? 2
          : pendingApplication
            ? 1
            : 0;
  const before = missingRequirements(db, student.id);
  const phase =
    stage === 4
      ? "After Internship"
      : stage === 3
        ? "During Internship"
        : "Before Internship";
  const documents =
    phase === "Before Internship"
      ? before
      : db.requirements.filter(
          (requirement) =>
            requirement.phase === phase &&
            requirement.classification === "Mandatory" &&
            latestSubmission(db, student.id, requirement.id)?.status !==
              "Approved",
        );
  const evaluationCount = placement
    ? db.evaluations.filter(
        (evaluation) =>
          evaluation.placementId === placement.id &&
          evaluation.status === "Pending",
      ).length
    : 0;
  const placementHref = placement
    ? `/dashboard/placements/${placement.id}`
    : "/dashboard/placements";
  const requirementsHref = `/dashboard/requirements?phase=${encodeURIComponent(phase)}`;
  const unsubmittedAttendance =
    ongoing &&
    (db.attendance ?? []).some(
      (entry) => entry.placementId === ongoing.id && !entry.reportId,
    );
  const readyForCompletion =
    ongoing &&
    hoursCompletionApproved(db, ongoing) &&
    completionProblems(db, ongoing.id).length === 0;
  const weeklyReportDue =
    prefs.progressAlerts && ongoing && missingWeeklyReport(db, ongoing, today);
  const [message, action, href] = (() => {
    if (stage === 4)
      return [
        "Your placement is marked complete.",
        documents.length
          ? "Review completion documents"
          : "View completed placement",
        documents.length ? requirementsHref : placementHref,
      ];
    if (stage === 3 && readyForCompletion)
      return [
        "Your recorded obligations are complete. Your Faculty Adviser can approve placement completion.",
        "View completion readiness",
        `${placementHref}#completion`,
      ];
    if (stage === 3 && unsubmittedAttendance)
      return [
        "Recorded attendance is waiting to be included in a weekly report.",
        "Submit weekly report",
        `/dashboard/progress/weekly/create?placement=${ongoing.id}`,
      ];
    if (stage === 3 && weeklyReportDue)
      return [
        "Your weekly report is due.",
        "Submit weekly report",
        `/dashboard/progress/weekly/create?placement=${ongoing.id}`,
      ];
    if (stage === 3)
      return [
        "Keep attendance and weekly reports up to date. The assigned Intern Supervisor reviews submitted hours.",
        "Open attendance",
        `/dashboard/attendance?placement=${ongoing?.id}`,
      ];
    if (ongoing)
      return [
        `Your internship starts on ${ongoing.startDate}.`,
        "View placement",
        placementHref,
      ];
    if (stage === 2)
      return [
        "An accepted application is awaiting a placement record.",
        "Review applications",
        "/dashboard/applications?status=Accepted",
      ];
    if (stage === 1)
      return [
        "Your application is awaiting a decision.",
        "Track applications",
        "/dashboard/applications?status=Pending",
      ];
    if (before.length)
      return [
        "Check which mandatory documents still need approval.",
        "Review requirements",
        requirementsHref,
      ];
    return [
      "Your preparation requirements are approved.",
      "Browse opportunities",
      "/dashboard/internships?available=true",
    ];
  })();
  const milestoneComplete =
    stage === 4 && documents.length === 0 && evaluationCount === 0;
  const actionableDocuments = documents.filter((requirement) => {
    const submission = latestSubmission(db, student.id, requirement.id);
    return !submission || submission.status === "Rejected";
  });
  const pendingDocuments = documents.length - actionableDocuments.length;
  const pendingReports = ongoing
    ? db.reports.filter(
        (report) =>
          report.placementId === ongoing.id &&
          reviewState(report.status) === "Pending",
      ).length
    : 0;
  const returnedReport =
    ongoing &&
    db.reports.find(
      (report) =>
        report.placementId === ongoing.id &&
        reviewState(report.status) === "Rejected" &&
        !db.reports.some(
          (later) =>
            later.placementId === report.placementId &&
            later.kind === report.kind &&
            later.workDate === report.workDate &&
            later.periodEnd === report.periodEnd &&
            later.submittedAt > report.submittedAt,
        ),
    );
  return (
    <div className="student-workspace">
      <PageHeader title={`Welcome, ${student.firstName}`} />
      <section
        className="journey signature-surface"
        aria-labelledby="journey-title"
      >
        <div className="journey-intro">
          <div>
            <span className="journey-kicker">Internship workspace</span>
            <h2 id="journey-title">Your internship journey</h2>
            {placement && (
              <p className="journey-position">
                {opportunityFor(db, placement).title}
                <span>{companyFor(db, placement).name}</span>
              </p>
            )}
            <p>{message}</p>
          </div>
          <Link className="primary-action" href={href}>
            {action}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
        <ol className="journey-stages">
          {stages.map(({ label, Icon }, index) => {
            const state =
              index < stage || (index === stage && milestoneComplete)
                ? "Complete"
                : index === stage
                  ? "Current"
                  : "Ahead";
            return (
              <li
                key={label}
                data-state={state}
                aria-current={index === stage ? "step" : undefined}
              >
                <span className="journey-stage-icon">
                  {state === "Complete" ? (
                    <Check size={18} aria-hidden="true" />
                  ) : (
                    <Icon size={18} aria-hidden="true" />
                  )}
                </span>
                <span>
                  <strong>{label}</strong>
                  <small>{state}</small>
                </span>
              </li>
            );
          })}
        </ol>
        {placement && progress && (
          <div className="journey-details">
            <div className="journey-progress-label">
              <strong>
                {progress.reviewed} / {placement.requiredHours} approved hours
              </strong>
              <span>{progress.percent}% complete</span>
            </div>
            <progress
              aria-label="Approved internship hours"
              aria-valuetext={`${progress.reviewed} of ${placement.requiredHours} hours approved`}
              max={100}
              value={Math.min(progress.percent, 100)}
            />
            <div className="journey-progress-label">
              <small>{progress.remaining} approved hours remaining</small>
              <small>
                Placement ends{" "}
                <time dateTime={placement.endDate}>{placement.endDate}</time>
              </small>
            </div>
          </div>
        )}
      </section>
      <div className="student-task-layout">
        <section aria-labelledby="student-tasks">
          <h2 id="student-tasks">Your next steps</h2>
          {actionableDocuments.length || returnedReport ? (
            <ul className="editorial-list">
              {actionableDocuments.map((requirement) => (
                <li key={requirement.id}>
                  <span>
                    <strong>{requirement.name}</strong>
                    <small>
                      {latestSubmission(db, student.id, requirement.id)
                        ?.status === "Rejected"
                        ? "Needs correction"
                        : "Mandatory document"}
                    </small>
                  </span>
                  <Link
                    href={`/dashboard/requirements/submissions/create?student=${student.id}&requirement=${requirement.id}`}
                  >
                    Open document task
                  </Link>
                </li>
              ))}
              {returnedReport && (
                <li>
                  <span>
                    <strong>Revise your report</strong>
                    <small>
                      Read the supervisor feedback before resubmitting.
                    </small>
                  </span>
                  <Link
                    href={`/dashboard/progress/reports/${returnedReport.id}`}
                  >
                    Open report
                  </Link>
                </li>
              )}
            </ul>
          ) : (
            <p className="editorial-muted">
              No documents or reports need your attention right now.
            </p>
          )}
        </section>
        {(pendingDocuments > 0 ||
          pendingReports > 0 ||
          evaluationCount > 0 ||
          stage === 1 ||
          (stage === 2 && !ongoing) ||
          readyForCompletion) && (
          <section aria-labelledby="student-waiting">
            <h2 id="student-waiting">Waiting on others</h2>
            <ul className="editorial-list">
              {pendingDocuments > 0 && (
                <li>
                  <span>
                    <strong>Document verification</strong>
                    <small>Faculty or coordinator review</small>
                  </span>
                  <Link href={requirementsHref}>
                    {pendingDocuments} waiting
                  </Link>
                </li>
              )}
              {pendingReports > 0 && (
                <li>
                  <span>
                    <strong>Hours approval</strong>
                    <small>Intern Supervisor review</small>
                  </span>
                  <Link href="/dashboard/progress?view=reports&reportStatus=Pending">
                    {pendingReports} waiting
                  </Link>
                </li>
              )}
              {evaluationCount > 0 && (
                <li>
                  <span>
                    <strong>Evaluations</strong>
                    <small>Assigned evaluators</small>
                  </span>
                  <Link
                    href={`/dashboard/evaluations?status=Pending&placement=${placement?.id}`}
                  >
                    {evaluationCount} waiting
                  </Link>
                </li>
              )}
              {stage === 1 && <li>Application decision</li>}
              {stage === 2 && !ongoing && (
                <li>Placement assignment by the coordinator</li>
              )}
              {readyForCompletion && (
                <li>Placement completion approval by your Faculty Adviser</li>
              )}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
