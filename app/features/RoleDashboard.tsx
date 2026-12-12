"use client";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Building2,
  CalendarCheck,
  CheckCircle2,
  ClipboardList,
  FilePenLine,
  FileCheck2,
  FileText,
  GraduationCap,
  Settings,
  UserPlus,
  UserRound,
  Users,
  Briefcase,
  MapPinned,
} from "lucide-react";
import {
  MetricLink,
  PageHeader,
  RecordState,
  RowLink,
  Status,
} from "../components/ui";
import {
  available,
  get,
  latestSubmission,
  appliedTo,
  missingWeeklyReport,
  partnership,
  postingStatus,
  remainingSlots,
  reviewState,
  roleLabel,
  studentFor,
  canReviewStudent,
} from "../lib/rules";
import { useData } from "./shared";

export function RoleDashboard() {
  const { db, account, prefs } = useData(),
    year = prefs.academicYear;
  const profile = db.supervisors.find((s) => s.accountId === account.id),
    faculty = db.faculty.find((f) => f.accountId === account.id);
  const company = db.companies.find((c) => c.id === profile?.companyId);
  if (
    ["Company Supervisor", "Intern Supervisor"].includes(account.role) &&
    !company
  )
    return (
      <RecordState
        title="Company profile unavailable"
        message="Ask the coordinator to check the account relationship."
      />
    );
  const companyApplications = db.applications.filter(
    (application) => application.academicYear === year,
  );
  const student = db.students.find((s) => s.accountId === account.id);
  const ps = db.placements.filter((p) => p.academicYear === year),
    opps = db.opportunities.filter((o) => o.academicYear === year);
  const reports = db.reports.filter((r) =>
      ps.some((p) => p.id === r.placementId),
    ),
    ongoingReports = reports.filter((r) =>
      ps.some((p) => p.id === r.placementId && p.status === "Ongoing"),
    );
  const pendingReports = ongoingReports.filter(
    (r) => reviewState(r.status) === "Pending",
  );
  const pendingEvals = db.evaluations.filter(
    (e) =>
      e.status === "Pending" &&
      ps.some((p) => p.id === e.placementId && p.status === "Ongoing") &&
      (account.role === "Company Supervisor" ||
        account.role === "Student" ||
        e.evaluatorId === account.id),
  );
  const currentStudents = db.students.filter(
    (s) => s.academicYear === year && canReviewStudent(db, account, s.id),
  );
  const currentSubs = currentStudents.flatMap((s) =>
    db.requirements
      .map((r) => latestSubmission(db, s.id, r.id))
      .filter((r) => !!r),
  );
  const metrics: [string, number, string][] = [];
  if (account.role === "Faculty Adviser") {
    const own = ps.filter((p) => p.adviserId === faculty?.id),
      ids = new Set(own.map((p) => p.id));
    metrics.push(
      [
        "Total assigned students",
        db.students.filter(
          (s) => s.academicYear === year && s.adviserId === faculty?.id,
        ).length,
        `/dashboard/students?adviser=${faculty?.id}`,
      ],
      [
        "Pending requirement reviews",
        currentSubs.filter((s) => s.status === "Pending").length,
        "/dashboard/requirements?view=submissions&status=Pending&attempt=latest",
      ],
      [
        "Active internship placements",
        own.filter((p) => p.status === "Ongoing").length,
        `/dashboard/placements?adviser=${faculty?.id}&status=Ongoing`,
      ],
      [
        "Pending progress reports",
        pendingReports.filter((r) => ids.has(r.placementId)).length,
        `/dashboard/progress?view=reports&reportStatus=Pending&status=Ongoing&adviser=${faculty?.id}`,
      ],
      [
        "Completed internship placements",
        own.filter((p) => p.status === "Completed").length,
        `/dashboard/placements?adviser=${faculty?.id}&status=Completed`,
      ],
      [
        "Pending evaluations",
        pendingEvals.length,
        `/dashboard/evaluations?evaluator=${account.id}&status=Pending&placementStatus=Ongoing`,
      ],
    );
  } else if (account.role === "Company Supervisor") {
    metrics.push(
      ["Total internship opportunities", opps.length, "/dashboard/internships"],
      [
        "Total assigned internship opportunities",
        opps.filter((o) => o.supervisorIds?.length).length,
        "/dashboard/internships?assigned=true",
      ],
      [
        "Pending internship posting approvals",
        opps.filter((o) => o.status.startsWith("Pending Approval")).length,
        "/dashboard/internships?status=Pending%20(all%20stages)",
      ],
      [
        "Approved internship postings",
        opps.filter((o) => o.status === "Approved").length,
        "/dashboard/internships?status=Approved",
      ],
      [
        "Active internship postings",
        opps.filter((o) => postingStatus(db, o.id) === "Active").length,
        "/dashboard/internships?status=Active",
      ],
      [
        "Total available internship slots",
        opps
          .filter((o) => available(db, o.id))
          .reduce((n, o) => n + remainingSlots(db, o.id), 0),
        "/dashboard/internships?available=true",
      ],
      [
        "Total Intern Supervisors",
        db.supervisors.filter(
          (s) => get(db.accounts, s.accountId).role === "Intern Supervisor",
        ).length,
        `/dashboard/partners/${company!.id}#supervisors`,
      ],
      [
        "Total current interns",
        ps.filter((p) => p.status === "Ongoing").length,
        "/dashboard/placements?status=Ongoing",
      ],
    );
  } else if (account.role === "Intern Supervisor") {
    metrics.push(
      [
        "Total assigned interns",
        new Set(ps.map((p) => studentFor(db, p).id)).size,
        "/dashboard/students?interns=true",
      ],
      [
        "Pending progress reports",
        pendingReports.length,
        "/dashboard/progress?view=reports&reportStatus=Pending&status=Ongoing",
      ],
      [
        "Approved progress reports",
        reports.filter((r) => reviewState(r.status) === "Approved").length,
        "/dashboard/progress?view=reports&reportStatus=Approved",
      ],
      [
        "Pending student evaluations",
        pendingEvals.length,
        `/dashboard/evaluations?evaluator=${account.id}&status=Pending&placementStatus=Ongoing`,
      ],
      [
        "Completed student evaluations",
        db.evaluations.filter(
          (e) =>
            e.evaluatorId === account.id &&
            e.status === "Submitted" &&
            ps.some((p) => p.id === e.placementId),
        ).length,
        `/dashboard/evaluations?evaluator=${account.id}&status=Submitted`,
      ],
    );
  } else {
    const apps = db.applications.filter((a) => a.academicYear === year);
    metrics.push(
      [
        "Available opportunities",
        opps.filter(
          (o) =>
            available(db, o.id) &&
            (!student || !appliedTo(db, student.id, o.id)),
        ).length,
        "/dashboard/internships?available=true",
      ],
      ...(["Pending", "Accepted", "Rejected"] as const).map(
        (status) =>
          [
            `${status} applications`,
            apps.filter((a) => a.status === status).length,
            `/dashboard/applications?status=${status}`,
          ] as [string, number, string],
      ),
      ...(["Ongoing", "Completed", "Terminated"] as const).map(
        (status) =>
          [
            `${status} placements`,
            ps.filter((p) => p.status === status).length,
            `/dashboard/placements?status=${status}`,
          ] as [string, number, string],
      ),
    );
  }
  /* ---- "Needs attention": reminders governed by the user's alert preferences ---- */
  const reminders: {
    key: string;
    href: string;
    count: number;
    label: string;
  }[] = [];
  if (prefs.progressAlerts)
    reminders.push({
      key: "progress",
      href:
        account.role === "Student"
          ? "/dashboard/progress/weekly/create"
          : "/dashboard/progress?view=reports&reportStatus=Pending&status=Ongoing",
      count:
        account.role === "Student"
          ? ps.filter((p) =>
              missingWeeklyReport(db, p, new Date().toISOString().slice(0, 10)),
            ).length
          : pendingReports.length,
      label:
        account.role === "Student"
          ? "Weekly reports due"
          : "Local progress reminders",
    });
  if (prefs.evaluationAlerts)
    reminders.push({
      key: "evaluation",
      href: `/dashboard/evaluations?status=Pending&placementStatus=Ongoing${["Faculty Adviser", "Intern Supervisor"].includes(account.role) ? `&evaluator=${account.id}` : ""}`,
      count: pendingEvals.length,
      label: "Local evaluation reminders",
    });
  if (prefs.requirementAlerts && account.role === "Faculty Adviser")
    reminders.push({
      key: "requirements",
      href: "/dashboard/requirements?view=submissions&status=Pending&attempt=latest",
      count: currentSubs.filter((s) => s.status === "Pending").length,
      label: "Local requirement reminders",
    });
  if (prefs.requirementAlerts && account.role === "Student")
    for (const phase of [
      "Before Internship",
      "During Internship",
      "After Internship",
    ])
      reminders.push({
        key: phase,
        href: `/dashboard/requirements?phase=${encodeURIComponent(phase)}`,
        count: db.requirements
          .filter((r) => r.phase === phase)
          .map((r) =>
            student ? latestSubmission(db, student.id, r.id) : undefined,
          )
          .filter((s) => s && s.status !== "Approved").length,
        label: `${phase} document reminders`,
      });
  if (
    prefs.partnershipAlerts &&
    account.role === "Company Supervisor" &&
    company
  )
    reminders.push({
      key: "partnership",
      href: `/dashboard/partners/${company.id}`,
      count: partnership(db, company.id) === "Expiring Soon" ? 1 : 0,
      label: "Local partnership expiration reminder",
    });
  /* ---- KPI grouping: pipelines render as connected strips, the rest as tiles ---- */
  const byLabel = (label: string) => metrics.find(([name]) => name === label);
  const tiles = (labels: string[]) =>
    labels
      .map(byLabel)
      .filter((m): m is [string, number, string] => !!m)
      .map(([label, count, href]) => (
        <MetricLink key={label} href={href} count={count} label={label} />
      ));
  type Group = { title: string; labels: string[]; strip?: boolean };
  const groups: Group[] =
    account.role === "Faculty Adviser"
      ? [
          {
            title: "Students",
            labels: ["Total assigned students", "Pending requirement reviews"],
          },
          {
            title: "Placements",
            labels: [
              "Active internship placements",
              "Completed internship placements",
            ],
            strip: true,
          },
          {
            title: "Reviews",
            labels: ["Pending progress reports", "Pending evaluations"],
            strip: true,
          },
        ]
      : account.role === "Company Supervisor"
        ? [
            {
              title: "Internship postings",
              labels: [
                "Total internship opportunities",
                "Total assigned internship opportunities",
                "Pending internship posting approvals",
                "Approved internship postings",
                "Active internship postings",
                "Total available internship slots",
              ],
            },
            {
              title: "People",
              labels: ["Total Intern Supervisors", "Total current interns"],
              strip: true,
            },
          ]
        : account.role === "Intern Supervisor"
          ? [
              { title: "Assignments", labels: ["Total assigned interns"] },
              {
                title: "Progress reports",
                labels: [
                  "Pending progress reports",
                  "Approved progress reports",
                ],
                strip: true,
              },
              {
                title: "Student evaluations",
                labels: [
                  "Pending student evaluations",
                  "Completed student evaluations",
                ],
                strip: true,
              },
            ]
          : [
              {
                title: "Opportunities",
                labels: ["Available opportunities"],
              },
              {
                title: "My applications",
                labels: [
                  "Pending applications",
                  "Accepted applications",
                  "Rejected applications",
                ],
                strip: true,
              },
              {
                title: "My placements",
                labels: [
                  "Ongoing placements",
                  "Completed placements",
                  "Terminated placements",
                ],
                strip: true,
              },
            ];
  type Action = [string, string, typeof Users];
  const actions: Action[] = [
    ...(account.role === "Student"
      ? ([
          ["My Profile", `/dashboard/students/${student?.id}`, GraduationCap],
          ["Internship Requirements", "/dashboard/requirements", FileCheck2],
          ["Daily Attendance Record", "/dashboard/attendance", CalendarCheck],
          ["Weekly Report", "/dashboard/progress/weekly/create", FilePenLine],
        ] as Action[])
      : []),
    ...(account.role === "Faculty Adviser"
      ? ([
          ["Pre-Register Student", "/dashboard/students/create", UserPlus],
          ["Assigned students", "/dashboard/students", Users],
          [
            "Company-based progress monitoring",
            "/dashboard/progress?view=reports",
            Activity,
          ],
        ] as Action[])
      : []),
    ...(account.role === "Company Supervisor" && company
      ? ([
          ["Application Management", "/dashboard/applications", FileText],
          [
            "Company Profile and Intern Supervisor Management",
            `/dashboard/partners/${company.id}`,
            Building2,
          ],
          [
            "Create Internship Posting",
            "/dashboard/internships/create",
            Briefcase,
          ],
        ] as Action[])
      : []),
    ...(account.role === "Intern Supervisor" && profile
      ? ([
          [
            "Supervisor Profile",
            `/dashboard/partners/${profile.companyId}/supervisors/${profile.id}`,
            UserRound,
          ],
          ["My Interns", "/dashboard/students?interns=true", Users],
        ] as Action[])
      : []),
    ["Internship Placements", "/dashboard/placements", MapPinned],
    ["Internship Evaluation", "/dashboard/evaluations", ClipboardList],
    ["Account Settings", "/dashboard/settings", Settings],
  ];
  return (
    <>
      <PageHeader
        title={
          account.role === "Company Supervisor"
            ? "Company OJT Coordinator / Company OJT Supervisor Dashboard"
            : account.role === "Intern Supervisor"
              ? "Intern Lead / Internship Supervisor Dashboard"
              : `${roleLabel(account.role)} Dashboard`
        }
        description={`${account.name} / Academic year ${year} / Authorized shared browser-local records`}
      />
      <section className="attention-summary">
        <h2>Needs attention</h2>
        {reminders.length ? (
          <div className="metric-links metric-links--urgent">
            {reminders.map((item, index) => (
              <MetricLink
                key={item.key}
                href={item.href}
                count={item.count}
                label={item.label}
                tone={index === 0 ? "urgent" : undefined}
              />
            ))}
          </div>
        ) : (
          <p className="all-clear">
            <CheckCircle2 size={16} aria-hidden="true" />
            Reminders are switched off in Settings.
          </p>
        )}
      </section>
      <div className="dashboard-grid">
        <div className="dashboard-main">
          <section>
            <h2>Overview</h2>
            <div className="summary-groups">
              {groups.map((group) => (
                <div
                  className={`summary-group${group.strip || group.labels.length < 3 ? "" : " is-wide"}`}
                  key={group.title}
                >
                  <h3>{group.title}</h3>
                  <div
                    className={`metric-links${group.strip ? " metric-links--strip" : ""}`}
                  >
                    {tiles(group.labels)}
                  </div>
                </div>
              ))}
            </div>
          </section>
          {account.role === "Company Supervisor" && company && (
            <section>
              <h2>Partnership status</h2>
              <div className="panel">
                <dl className="partnership-card">
                  <div>
                    <dt>Active MOA status</dt>
                    <dd>
                      <Status>{partnership(db, company.id)}</Status>
                    </dd>
                  </div>
                  <div>
                    <dt>MOA expiration date</dt>
                    <dd>{company.moaEnd}</dd>
                  </div>
                  <div>
                    <dt>Expired MOAs</dt>
                    <dd>{partnership(db, company.id) === "Expired" ? 1 : 0}</dd>
                  </div>
                </dl>
              </div>
              {
                <div className="panel">
                  <h3>Applications</h3>
                  <dl className="partnership-card">
                    <div>
                      <dt>Total applications received</dt>
                      <dd>{companyApplications.length}</dd>
                    </div>
                    {(["Pending", "Accepted", "Rejected"] as const).map(
                      (status) => (
                        <div key={status}>
                          <dt>{status} applications</dt>
                          <dd>
                            {
                              companyApplications.filter(
                                (application) => application.status === status,
                              ).length
                            }
                          </dd>
                        </div>
                      ),
                    )}
                  </dl>
                </div>
              }
            </section>
          )}
        </div>
        <aside
          className="dashboard-aside"
          aria-label="Shortcuts and recent activity"
        >
          <section>
            <h2>Workspace actions</h2>
            <ul className="quick-actions">
              {actions.map(([label, href, Icon]) => (
                <li key={label}>
                  <Link href={href}>
                    <Icon size={17} aria-hidden="true" />
                    {label}
                    <ArrowRight
                      className="qa-go"
                      size={15}
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h2>Recent activity</h2>
            <div className="panel panel-flush">
              <ul className="activity-list">
                {db.activities.slice(0, 8).map((a) => (
                  <li key={a.id}>
                    <span className="activity-dot" aria-hidden="true" />
                    <div className="activity-body">
                      <p>{a.message}</p>
                      <time dateTime={a.at}>
                        {new Date(a.at).toLocaleString([], {
                          month: "short",
                          day: "numeric",
                          hour: "numeric",
                          minute: "2-digit",
                        })}
                      </time>
                    </div>
                    <RowLink href={a.href}>Open related record</RowLink>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </aside>
      </div>
    </>
  );
}
