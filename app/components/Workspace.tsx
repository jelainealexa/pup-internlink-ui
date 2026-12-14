"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Fragment, ReactNode, useEffect, useRef, useState } from "react";
import {
  Activity,
  BarChart3,
  Briefcase,
  Building2,
  CalendarCheck,
  ChevronRight,
  ClipboardList,
  FileCheck2,
  FileText,
  GraduationCap,
  LayoutDashboard,
  Loader2,
  LogOut,
  MapPinned,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  UserCog,
  UserRound,
  Users,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { useApp } from "./AppProvider";
import { BrandLogo } from "./BrandLogo";
import { preferencesOf, roleLabel } from "../lib/rules";
import {
  ModuleLabelContext,
  SavedNotice,
  initials,
  moduleLabelFor,
} from "./ui";

type NavItem = { label: string; href: string; icon: LucideIcon };

const DESKTOP = "(min-width: 901px)";

/** One icon family (Lucide outline), chosen by destination rather than label. */
function iconFor(label: string, href: string, index: number): LucideIcon {
  if (index === 0) return LayoutDashboard;
  if (/#supervisors/.test(href)) return UsersRound;
  if (/\/supervisors\//.test(href)) return UserRound;
  if (/interns=true/.test(href)) return Users;
  if (/^Assigned students$/.test(label)) return Users;

  const segment = href.split("?")[0].split("#")[0].split("/")[2];

  switch (segment) {
    case "students":
      return GraduationCap;
    case "partners":
      return Building2;
    case "faculty":
      return UserCog;
    case "requirements":
      return FileCheck2;
    case "internships":
      return Briefcase;
    case "applications":
      return FileText;
    case "placements":
      return MapPinned;
    case "progress":
      return Activity;
    case "attendance":
      return CalendarCheck;
    case "evaluations":
      return ClipboardList;
    case "reports":
      return BarChart3;
    case "settings":
      return Settings;
    default:
      return LayoutDashboard;
  }
}

export function Workspace({ children }: { children: ReactNode }) {
  const { account, db, loading, error, refresh, logout } = useApp();
  const pathname = usePathname(),
    router = useRouter(),
    query = useSearchParams();

  useEffect(() => {
    if (!loading && !error && !account)
      router.replace(
        `/?next=${encodeURIComponent(pathname + (query.size ? `?${query}` : ""))}`,
      );
  }, [loading, error, account, pathname, router, query]);

  if (loading)
    return (
      <main className="page state-page">
        <p role="status">
          <Loader2 className="spin" size={18} aria-hidden="true" /> Loading
          workspace records…
        </p>
      </main>
    );

  if (error)
    return (
      <main className="page state-page">
        <section className="state-card">
          <h1>Data unavailable</h1>
          <p role="alert" className="error-message prototype-message">
            {error}
          </p>
          <div className="action-bar">
            <button className="primary-action" onClick={() => void refresh()}>
              Retry loading
            </button>
            <Link className="secondary-action" href="/">
              Return to sign in and recovery
            </Link>
          </div>
        </section>
      </main>
    );

  if (!account || !db)
    return (
      <main className="page state-page">
        <p role="status">
          <Loader2 className="spin" size={18} aria-hidden="true" /> Redirecting
          to sign in…
        </p>
      </main>
    );

  const prefs = preferencesOf(db, account.id);
  const studentId = db.students.find((s) => s.accountId === account.id)?.id;
  const profile = db.supervisors.find((s) => s.accountId === account.id);

  return (
    <WorkspaceFrame
      account={account}
      studentId={studentId}
      profile={profile}
      academicYear={prefs.academicYear}
      logout={logout}
      notice={<SavedNotice />}
    >
      {children}
    </WorkspaceFrame>
  );
}
export function WorkspaceFrame({
  account,
  studentId,
  profile,
  academicYear,
  logout,
  notice,
  children,
}: {
  account: Pick<import("../lib/domain").Account, "name" | "role">;
  studentId?: string;
  profile?: import("../lib/domain").Supervisor;
  academicYear?: string;
  logout: () => Promise<void>;
  notice?: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname(),
    router = useRouter();
  const [open, setOpen] = useState(() =>
    typeof window === "undefined" ? true : window.matchMedia(DESKTOP).matches,
  );

  const [logoutError, setLogoutError] = useState("");
  const navigationToggle = useRef<HTMLButtonElement>(null);

  // On small screens the navigation is a drawer: close it after navigating
  // and when Escape is pressed.
  const [lastPath, setLastPath] = useState(pathname);

  if (lastPath !== pathname) {
    setLastPath(pathname);
    if (typeof window !== "undefined" && !window.matchMedia(DESKTOP).matches)
      setOpen(false);
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (
        !event.defaultPrevented &&
        open &&
        event.key === "Escape" &&
        !window.matchMedia(DESKTOP).matches
      ) {
        setOpen(false);
        navigationToggle.current?.focus();
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const entries: string[][] =
    account.role === "Coordinator"
      ? [
          ["Overview", "/dashboard"],
          ["Students", "/dashboard/students"],
          ["Industry Partners", "/dashboard/partners"],
          ["Faculty Management", "/dashboard/faculty"],
          ["Requirements", "/dashboard/requirements"],
          ["Opportunities", "/dashboard/internships"],
          ["Applications", "/dashboard/applications"],
          ["Placements", "/dashboard/placements"],
          ["Progress Monitoring", "/dashboard/progress"],
          ["Evaluations", "/dashboard/evaluations"],
          ["Reports & Analytics", "/dashboard/reports"],
          ["Settings", "/dashboard/settings"],
        ]
      : [
          ["My dashboard", "/dashboard"],
          ...(account.role === "Student"
            ? [
                ["My profile", `/dashboard/students/${studentId}`],
                ["My requirements", "/dashboard/requirements?view=submissions"],
                ["Find opportunities", "/dashboard/internships"],
                ["My applications", "/dashboard/applications"],
                ["Log attendance", "/dashboard/attendance"],
              ]
            : []),
          ...(account.role === "Faculty Adviser"
            ? [
                ["Assigned students", "/dashboard/students"],
                [
                  "Requirement reviews",
                  "/dashboard/requirements?view=submissions",
                ],
              ]
            : []),
          ...(account.role === "Company Supervisor"
            ? [
                ["My company", profile ? `/dashboard/partners/${profile.companyId}` : "/dashboard/partners"],
                ["Internship Postings", "/dashboard/internships"],
                [
                  "Intern Supervisor Management",
                  profile ? `/dashboard/partners/${profile.companyId}#supervisors` : "/dashboard/partners#supervisors",
                ],
                ["Applications", "/dashboard/applications"],
              ]
            : []),
          ...(account.role === "Intern Supervisor"
            ? [
                [
                  "Supervisor Profile",
                  profile ? `/dashboard/partners/${profile.companyId}/supervisors/${profile.id}` : "/dashboard/settings",
                ],
                [
                  "Assigned Opportunities",
                  "/dashboard/internships?assigned=true",
                ],
                ["My Interns", "/dashboard/students?interns=true"],
              ]
            : []),
          [
            account.role === "Student"
              ? "My placements"
              : "Assigned placements",
            "/dashboard/placements",
          ],
          ...(account.role === "Company Supervisor" &&
          process.env.NEXT_PUBLIC_DATA_MODE === "supabase-auth"
            ? []
            : [
                ["Progress reports", "/dashboard/progress?view=reports"],
                ["Evaluations", "/dashboard/evaluations"],
              ]),
          ["Settings", "/dashboard/settings"],
        ];

  const modules: NavItem[] = entries.map(([label, href], index) => ({
    label,
    href,
    icon: iconFor(label, href, index),
  }));

  const navigationGroup = (href: string) =>
    account.role === "Student"
      ? /\/settings([?#]|$)/.test(href)
        ? "Account"
        : /\/(students|requirements|internships|applications)([/?#]|$)/.test(
              href,
            )
          ? "Your records"
          : "Internship"
      : /\/(reports|settings)([?#]|$)/.test(href)
        ? "System"
        : /\/(applications|placements|progress|attendance|evaluations)([?#]|$)/.test(
              href,
            ) ||
            (account.role === "Intern Supervisor" &&
              href.startsWith("/dashboard/students"))
          ? "Internship operations"
          : "Management";

  const isActive = (href: string) => {
    if (href.includes("#")) return false;
    const base = href.split(/[?#]/)[0];
    return (
      pathname === base ||
      (base !== "/dashboard" && pathname.startsWith(base + "/"))
    );
  };

  const moduleLabel = moduleLabelFor(pathname);
  const closeOnMobile = () => {
    if (!window.matchMedia(DESKTOP).matches) setOpen(false);
  };

  const ToggleIcon = open ? PanelLeftClose : PanelLeftOpen;

  return (
    <div
      className={`workspace ${open ? "navigation-expanded" : "navigation-collapsed"}`}
    >
      <div className="workspace-atmosphere" aria-hidden="true" />
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>

      <aside
        className={`sidebar-shell ${open ? "sidebar-open" : "sidebar-collapsed"}`}
      >
        <div className="sidebar-brand">
          <Link href="/dashboard" aria-label="INtrack dashboard">
            <BrandLogo variant="dark" />
          </Link>
        </div>

        <nav
          className="sidebar-nav"
          id="module-navigation"
          aria-label="Workspace modules"
          onClick={(event) => {
            if ((event.target as HTMLElement).closest("a")) closeOnMobile();
          }}
        >
          {modules.map(({ label, href, icon: Icon }, index) => (
            <Fragment key={label}>
              {index > 0 &&
                (index === 1 ||
                  navigationGroup(href) !==
                    navigationGroup(modules[index - 1].href)) && (
                  <>
                    <span className="sidebar-divider" aria-hidden="true" />
                    <span className="sidebar-group-label">
                      {navigationGroup(href)}
                    </span>
                  </>
                )}

              <Link
                className={`sidebar-link ${isActive(href) ? "sidebar-link-active" : ""}`}
                aria-current={
                  isActive(href) && pathname === href.split("?")[0]
                    ? "page"
                    : undefined
                }
                aria-label={open ? undefined : label}
                href={href}
                title={label}
              >
                <Icon size={19} strokeWidth={1.9} aria-hidden="true" />
                <span className="sidebar-link-text">{label}</span>
              </Link>
            </Fragment>
          ))}
        </nav>
      </aside>

      {open && (
        <div
          className="nav-scrim"
          aria-hidden="true"
          onClick={() => setOpen(false)}
        />
      )}

      <div className="workspace-main">
        <header className="workspace-header">
          <button
            type="button"
            className="nav-toggle"
            aria-label={open ? "Collapse navigation" : "Open navigation"}
            ref={navigationToggle}
            aria-expanded={open}
            aria-controls="module-navigation"
            onClick={() => setOpen(!open)}
          >
            <ToggleIcon size={19} aria-hidden="true" />
          </button>

          <Link
            href="/dashboard"
            className="topbar-brand"
            aria-label="INtrack dashboard"
          >
            <BrandLogo variant="dark" />
          </Link>

          <div className="topbar-context" aria-label="Current location">
            <span>{roleLabel(account.role)}</span>
            <ChevronRight size={14} aria-hidden="true" />
            <strong>{moduleLabel}</strong>
          </div>

          <div className="topbar-spacer" />
          <div className="session-info">
            <span className="avatar" aria-hidden="true">
              {initials(account.name)}
            </span>
            <div className="session-text">
              <strong>{account.name}</strong>
              <span>
                {roleLabel(account.role)}
                {academicYear && " \u00b7 " + academicYear}
              </span>
            </div>
            <button
              className="secondary-action btn-sm"
              onClick={async () => {
                try {
                  await logout();
                  router.replace("/");
                } catch (error) {
                  setLogoutError(
                    error instanceof Error
                      ? error.message
                      : "Could not sign out.",
                  );
                }
              }}
            >
              <LogOut size={16} aria-hidden="true" />
              Log out
            </button>
          </div>
        </header>

        <main className="workspace-content" id="main-content">
          {logoutError && (
            <p role="alert" className="error-message prototype-message">
              {logoutError}
            </p>
          )}
          {notice}
          <ModuleLabelContext.Provider value={moduleLabel}>
            {children}
          </ModuleLabelContext.Provider>
        </main>
      </div>
    </div>
  );
}
