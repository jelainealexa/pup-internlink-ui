"use client";
import Link from "next/link";
import {
  PageHeader,
  Search,
  Filter,
  Filters,
  RowLink,
  Stack,
  Status,
  Table,
  options,
  useFilters,
} from "../components/ui";
import { companyFor, get, nameOf, studentFor, reviewState } from "../lib/rules";
import {
  accountName,
  matches,
  searchMatches,
  useData,
  useYear,
} from "./shared";
export function ProgressReports() {
  const { db, account } = useData(),
    filters = useFilters(),
    year = useYear();
  const studentView = account.role === "Student";
  const date = new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
  const rows = db.reports.filter((r) => {
    const p = get(db.placements, r.placementId),
      s = studentFor(db, p);
    return (
      p.academicYear === year &&
      searchMatches(filters.value("q"), nameOf(s), s.studentNumber, r.tasks) &&
      matches(filters.value("student"), s.id) &&
      matches(filters.value("placement"), p.id) &&
      matches(filters.value("company"), companyFor(db, p).id) &&
      matches(filters.value("adviser"), p.adviserId) &&
      matches(filters.value("status"), p.status) &&
      matches(filters.value("reportStatus"), reviewState(r.status))
    );
  });
  return (
    <div className="report-workspace">
      <PageHeader
        title={
          studentView ? "My progress reports" : "Submitted Progress Reports"
        }
        description={
          studentView
            ? "Review your reported work and check which hours have been approved."
            : "Review submitted work and supervisor decisions."
        }
      >
        {["Coordinator", "Student"].includes(account.role) &&
          db.placements.some((p) => p.status === "Ongoing") && (
            <Link
              className="primary-action"
              href={`/dashboard/progress/weekly/create${filters.value("placement") ? `?placement=${encodeURIComponent(filters.value("placement"))}` : ""}`}
            >
              Submit weekly report
            </Link>
          )}
        <Link href="/dashboard/progress">Placement progress</Link>
      </PageHeader>
      <Filters
        count={rows.length}
        retainOnReset={["view", "year"]}
        className="progress-filters"
      >
        <Search
          placeholder={
            studentView
              ? "Search reported activities"
              : "Student, ID or reported activities"
          }
        />
        {!studentView && [
          <Filter
            key="company"
            name="company"
            secondary
            label="Company"
            choices={db.companies.map((c) => ({ value: c.id, label: c.name }))}
          />,
          <Filter
            key="adviser"
            name="adviser"
            secondary
            label="Faculty adviser"
            choices={db.faculty.map((f) => ({
              value: f.id,
              label: accountName(db, f.accountId),
            }))}
          />,
        ]}
        <Filter
          name="reportStatus"
          label="Report approval status"
          choices={options(["Pending", "Approved", "Rejected"])}
        />
        {!studentView && (
          <Filter
            name="status"
            secondary
            label="Placement status"
            choices={options(["Ongoing", "Completed", "Terminated"])}
          />
        )}
      </Filters>
      <Table
        headers={
          studentView
            ? [
                "Period",
                "Work summary",
                "Reported hours",
                "Review status",
                "Supervisor remarks",
                "Actions",
              ]
            : [
                "Report",
                "Student / Company",
                "Period",
                "Work summary",
                "Reported hours",
                "Review status",
                "Supervisor remarks",
                "Actions",
              ]
        }
        numeric={[studentView ? 2 : 4]}
        hrefs={rows.map((report) => `/dashboard/progress/reports/${report.id}`)}
        rows={rows.map((r) => {
          const p = get(db.placements, r.placementId);
          const period =
            r.periodEnd && r.periodEnd !== r.workDate
              ? date.formatRange(new Date(r.workDate), new Date(r.periodEnd))
              : date.format(new Date(r.workDate));
          const common = [
            period,
            <span className="report-excerpt" key="summary">
              {r.tasks}
            </span>,
            r.hours,
            <Status key="status">{reviewState(r.status)}</Status>,
            r.remarks || "—",
            <RowLink key={r.id} href={`/dashboard/progress/reports/${r.id}`}>
              View report
            </RowLink>,
          ];
          return studentView
            ? common
            : [
                r.id,
                <Stack
                  key="identity"
                  primary={nameOf(studentFor(db, p))}
                  secondary={companyFor(db, p).name}
                />,
                ...common,
              ];
        })}
      />
    </div>
  );
}
