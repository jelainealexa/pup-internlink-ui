"use client";
import { useContext } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { PortalSession } from "./SupabasePortal";
import { WorkspaceFrame } from "../components/Workspace";
import { PageHeader } from "../components/ui";
import { DashboardMetrics, ConnectedReports } from "./ConnectedAnalytics";
import { ConnectedAccount } from "./ConnectedAccount";
import { ConnectedPartners } from "./ConnectedPartners";
import { ConnectedCompletion } from "./ConnectedCompletion";
import { ConnectedWeekly } from "./ConnectedWeekly";
import { ConnectedAttendance } from "./ConnectedAttendance";
import { ConnectedPlacements } from "./ConnectedPlacements";
import { ConnectedReviews } from "./ConnectedReviews";
import { ConnectedStudent } from "./ConnectedStudent";
import { ConnectedStudents } from "./ConnectedStudents";
import { ConnectedFaculty } from "./ConnectedFaculty";
import { CoordinatorReview } from "./CoordinatorReview";

export function ConnectedWorkspace() {
  const session = useContext(PortalSession);
  const path = usePathname();
  const query = useSearchParams();
  if (!session) return <p role="alert">Sign in to open your workspace.</p>;
  const { role, token, logout } = session;
  const name = session.displayName || session.name;
  const settings = path === "/dashboard/settings";
  if (
    settings ||
    (role === "Intern Supervisor" && path === "/dashboard/internships")
  )
    return (
      <WorkspaceFrame
        account={{ role, name }}
        studentId={role === "Student" ? "me" : undefined}
        logout={logout}
      >
        <ConnectedAccount
          key={name + role + path}
          mode={settings ? "settings" : "assignments"}
        />
      </WorkspaceFrame>
    );
  const summary =
    path === "/dashboard" ? (
      <>
        <DashboardMetrics key={name + role} token={token} role={role} />
        <ConnectedAccount key={"alerts" + name + role} mode="reminders" />
      </>
    ) : null;
  if (path === "/dashboard/reports")
    return (
      <WorkspaceFrame
        account={{ role, name }}
        studentId={role === "Student" ? "me" : undefined}
        logout={logout}
      >
        {role === "Coordinator" ? (
          <ConnectedReports
            token={token}
            key={name + query.toString()}
            initial={query.get("category")}
          />
        ) : (
          <p role="alert">Reports are restricted to coordinators.</p>
        )}
      </WorkspaceFrame>
    );
  if (role !== "Company Supervisor" && path === "/dashboard/evaluations") {
    return (
      <WorkspaceFrame
        account={{ role, name }}
        studentId={role === "Student" ? "me" : undefined}
        logout={logout}
      >
        <ConnectedCompletion
          key={name + role + query.toString()}
          token={token}
          role={role}
        />
      </WorkspaceFrame>
    );
  }
  if (
    role !== "Company Supervisor" &&
    (path === "/dashboard/progress/weekly/create" ||
      path === "/dashboard/attendance" ||
      path === "/dashboard/attendance/create" ||
      path === "/dashboard/progress" ||
      path === "/dashboard/progress/reports")
  ) {
    return (
      <WorkspaceFrame
        account={{ role, name }}
        studentId={role === "Student" ? "me" : undefined}
        logout={logout}
      >
        {path === "/dashboard/progress/weekly/create" ? (
          <ConnectedWeekly key={name + role} token={token} role={role} />
        ) : (
          <ConnectedAttendance
            key={name + role + path + query.toString()}
            token={token}
            role={role}
          />
        )}
      </WorkspaceFrame>
    );
  }
  if (
    /^\/dashboard\/placements(?:\/(?:create|[1-9]\d*))?$/.test(path) ||
    (role === "Coordinator" &&
      /^\/dashboard\/applications(?:\/[1-9]\d*)?$/.test(path)) ||
    (role === "Intern Supervisor" &&
      (path === "/dashboard" || path === "/dashboard/students"))
  ) {
    return (
      <WorkspaceFrame
        account={{ role, name }}
        studentId={role === "Student" ? "me" : undefined}
        logout={logout}
      >
        {summary}
        <ConnectedPlacements
          showAttendance={role !== "Company Supervisor"}
          key={name + role + path + query.toString()}
          token={token}
        />
      </WorkspaceFrame>
    );
  }
  if (role === "Student")
    return (
      <WorkspaceFrame account={{ role, name }} studentId="me" logout={logout}>
        <ConnectedStudent key={path + name} token={token} />
      </WorkspaceFrame>
    );
  const adviser = role === "Faculty Adviser";
  const school = role === "Coordinator";
  if (
    (adviser &&
      path === "/dashboard/requirements" &&
      query.get("view") === "submissions") ||
    (role === "Company Supervisor" &&
      /^\/dashboard\/applications(?:\/[1-9]\d*)?$/.test(path))
  )
    return (
      <WorkspaceFrame account={{ role, name }} logout={logout}>
        <ConnectedReviews
          key={name + role + path + query.toString()}
          token={token}
          faculty={adviser}
        />
      </WorkspaceFrame>
    );
  if (
    (school || role === "Company Supervisor") &&
    (/^\/dashboard\/(partners|internships)(\/|$)/.test(path) ||
      (!school && path === "/dashboard"))
  )
    return (
      <WorkspaceFrame account={{ role, name }} logout={logout}>
        {summary}
        <ConnectedPartners
          key={role + path + query.toString()}
          token={token}
          school={school}
        />
      </WorkspaceFrame>
    );
  if (
    (role === "Coordinator" || adviser) &&
    (path === "/dashboard/students" ||
      path.startsWith("/dashboard/students/") ||
      (adviser && path === "/dashboard"))
  )
    return (
      <WorkspaceFrame account={{ role, name }} logout={logout}>
        {summary}
        <ConnectedStudents key={path + role} token={token} adviser={adviser} />
      </WorkspaceFrame>
    );
  if (role !== "Coordinator")
    return (
      <WorkspaceFrame account={{ role, name }} logout={logout}>
        <PageHeader
          title="Page unavailable"
          description="This page is unavailable for your account."
        />
        <Link href="/dashboard">Return to dashboard</Link>
      </WorkspaceFrame>
    );
  const isCatalog =
    /^\/dashboard\/requirements(?:\/create|\/[1-9]\d*\/edit)?$/.test(path) &&
    query.get("view") !== "submissions" &&
    !query.has("student") &&
    !query.has("status");
  return (
    <WorkspaceFrame account={{ role, name }} logout={logout}>
      {summary}
      {path === "/dashboard/faculty" ||
      path.startsWith("/dashboard/faculty/") ? (
        <ConnectedFaculty key={path} token={token} />
      ) : isCatalog || path === "/dashboard" ? (
        <CoordinatorReview token={token} key={path} />
      ) : (
        <>
          <PageHeader
            title="Page unavailable"
            description="Choose a section from the navigation menu."
          />
          <Link className="secondary-action" href="/dashboard/requirements">
            View requirements
          </Link>
        </>
      )}
    </WorkspaceFrame>
  );
}
