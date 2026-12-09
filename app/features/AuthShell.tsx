
import type { ReactNode } from "react";
import { BrandLogo } from "../components/BrandLogo";

export function AuthShell({
  title,
  children,
  below,
  logoSrc,
}: {
  title: string;
  children: ReactNode;
  below?: ReactNode;
  logoSrc?: string;
}) {
  return (
    <main className="page login-page login-page--studio signature-surface">
      <header className="login-identity">
        {logoSrc ? (
          <img
            src={logoSrc}
            alt="INtrack"
            className="intrack-logo"
          />
        ) : (
          <BrandLogo variant="dark" />
        )}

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
