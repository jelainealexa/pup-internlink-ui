import type { ReactNode } from "react";

export function AuthShell({
  title,
  children,
  below,
}: {
  title: string;
  children: ReactNode;
  below?: ReactNode;
}) {
  return (
    <main className="page login-page login-page--studio signature-surface">
      <header className="login-identity">
        <span className="brand-mark" aria-hidden="true">
          IN
        </span>
        <h1>INtrack</h1>
        <p>Academic internship management</p>
      </header>
      <div className="login-access">
        <section className="prototype-box" aria-label={title}>
          <h2>{title}</h2>
          {children}
        </section>
        {below}
      </div>
    </main>
  );
}
