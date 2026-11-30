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
import { Status } from "../components/ui";
import {
  completionProblems,
  companyFor,
  hours,
  latestSubmission,
  missingRequirements,
  placementsForStudent,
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
    ongoing && completionProblems(db, ongoing.id).length === 0;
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
        "Your recorded obligations are complete. The coordinator can confirm completion.",
        "View completion readiness",
        `${placementHref}#completion`,
      ];
    if (stage === 3 && unsubmittedAttendance)
      return [
        "Recorded attendance is waiting to be included in a weekly report.",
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
  return (
    <section
      className="journey signature-surface"
      aria-labelledby="journey-title"
    >
      <div className="journey-intro">
        <div>
          <h2 id="journey-title">Your internship journey</h2>
          <p>{message}</p>
        </div>
        <Link className="accent-action" href={href}>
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
      <div className="journey-details">
        {placement && progress && (
          <div>
            <div className="journey-progress-label">
              <strong>
                {progress.reviewed} / {placement.requiredHours} approved hours
              </strong>
              <Status>{placement.status}</Status>
            </div>
            <progress
              aria-label="Approved internship hours"
              aria-valuetext={`${progress.reviewed} of ${placement.requiredHours} hours approved`}
              max={100}
              value={Math.min(progress.percent, 100)}
            />
            <small>
              {companyFor(db, placement).name} · Ends {placement.endDate}
            </small>
          </div>
        )}
        <div>
          <Link href={requirementsHref}>{phase} requirements</Link>
          <small>
            {documents.length
              ? `${documents.length} mandatory document${documents.length === 1 ? "" : "s"} awaiting approval`
              : "Mandatory documents approved"}
          </small>
        </div>
        {evaluationCount > 0 && (
          <div>
            <Link
              href={`/dashboard/evaluations?status=Pending&placement=${placement?.id}`}
            >
              {evaluationCount} pending evaluations
            </Link>
            <small>Awaiting evaluator submission</small>
          </div>
        )}
      </div>
    </section>
  );
}
