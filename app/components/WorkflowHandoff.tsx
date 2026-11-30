import Link from "next/link";
import type { ReactNode } from "react";

export function WorkflowHandoff({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: { href: string; label: string };
}) {
  return (
    <aside className="workflow-handoff" aria-label={title}>
      <div>
        <strong>{title}</strong>
        <p>{children}</p>
      </div>
      {action && (
        <Link className="secondary-action" href={action.href}>
          {action.label}
        </Link>
      )}
    </aside>
  );
}
