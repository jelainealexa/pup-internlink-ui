"use client";
import { useContext } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { PortalSession } from "./SupabasePortal";
import { WorkspaceFrame } from "../components/Workspace";
import { PageHeader } from "../components/ui";
import { CoordinatorReview } from "./CoordinatorReview";

export function ConnectedWorkspace() {
  const session = useContext(PortalSession);
  const path = usePathname();
  const query = useSearchParams();
  if (!session) return <p role="alert">Sign in to open your workspace.</p>;
  const { role, token, name, logout } = session;
  if (role !== "Coordinator")
    return (
      <main className="page state-page">
        <section className="state-card">
          <h1>{role}</h1>
          <p>
            Your account is verified. Dashboard integration for this role is
            pending.
          </p>
          <button className="secondary-action" onClick={logout}>
            Sign out
          </button>
        </section>
      </main>
    );
  const isCatalog =
    /^\/dashboard\/requirements(?:\/create|\/[1-9]\d*\/edit)?$/.test(path) &&
    query.get("view") !== "submissions" &&
    !query.has("student") &&
    !query.has("status");
  return (
    <WorkspaceFrame account={{ role, name }} logout={logout}>
      {isCatalog || path === "/dashboard" ? (
        <CoordinatorReview token={token} key={path} />
      ) : (
        <>
          <PageHeader
            title="Module not connected"
            description="This section is not available in the Supabase workspace yet."
          />
          <Link className="secondary-action" href="/dashboard/requirements">
            View requirements
          </Link>
        </>
      )}
    </WorkspaceFrame>
  );
}
