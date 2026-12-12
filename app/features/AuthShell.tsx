import type { ReactNode } from "react";
import { BrandLogo } from "../components/BrandLogo";
import { SignInBrand } from "./SignInBrand";

export function AuthShell({
  title,
  children,
  below,
  logoSrc,
  animateLogo = false,
}: {
  title: string;
  children: ReactNode;
  below?: ReactNode;
  logoSrc?: string;
  animateLogo?: boolean;
}) {
  const logo = logoSrc ? (
    <img
      src={logoSrc}
      alt="INtrack"
      className="intrack-logo"
      width={animateLogo ? 1818 : undefined}
      height={animateLogo ? 865 : undefined}
    />
  ) : (
    <BrandLogo variant="dark" />
  );

  return (
    <main className="page login-page login-page--studio signature-surface">
      <header className="login-identity">
        {animateLogo ? (
          <SignInBrand logo={logo} />
        ) : (
          <>
            {logo}
            <p>Academic internship management</p>
          </>
        )}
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