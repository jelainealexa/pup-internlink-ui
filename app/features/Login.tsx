"use client";

import { useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useApp } from "../components/AppProvider";
import { Field, SaveForm, text } from "../components/ui";
import { preferencesOf } from "../lib/rules";
import Link from "next/link";
import { PasswordField } from "./AccountAccess";
import { AuthShell } from "./AuthShell";
import { DemoAccounts } from "./DemoAccounts";

export function Login() {
  const { account, db, login, loading, error, service } = useApp();
  const router = useRouter(),
    query = useSearchParams();
  useEffect(() => {
    if (!account || !db) return;
    const destination = query.get("next");
    router.replace(
      destination?.startsWith("/dashboard") && !destination.startsWith("//")
        ? destination
        : account.role === "Coordinator"
          ? preferencesOf(db, account.id).landingPage
          : "/dashboard",
    );
  }, [account, db, query, router]);
  const formArea = useRef<HTMLDivElement>(null);
  function selectAccount(email: string, password: string) {
    const form = formArea.current?.querySelector("form");
    const emailField = form?.elements.namedItem("email");
    const passwordField = form?.elements.namedItem("password");
    if (
      emailField instanceof HTMLInputElement &&
      passwordField instanceof HTMLInputElement
    ) {
      emailField.value = email;
      passwordField.value = password;
      emailField.focus();
    }
  }
  const demoEnabled =
    process.env.NEXT_PUBLIC_DATA_MODE !== "api" &&
    (process.env.NODE_ENV === "development" ||
      process.env.NEXT_PUBLIC_ENABLE_DEVELOPER_TOOLS === "true") &&
    service.mode === "demo";
  return (
    <AuthShell
      title="Sign in"
      logoSrc="/brand/signup-logo.png"
      animateLogo
      below={demoEnabled ? <DemoAccounts selectAccount={selectAccount} /> : undefined}
    >
      {error && (
        <p
          className="prototype-message error-message auth-feedback"
          role="alert"
        >
          {error}
        </p>
      )}
      <div ref={formArea}>
        <SaveForm
          authentication
          unavailable={loading}
          pendingLabel="Signing in..."
          submit="Sign in"
          footer={
            <p className="auth-secondary">
              First time here?{" "}
              <Link href="/activate">Activate your account</Link>
            </p>
          }
          save={async (data) => {
            await login(
              text(data, "email"),
              String(data.get("password") ?? ""),
            );
          }}
        >
          <Field
            label="Email address"
            name="email"
            type="email"
            autoComplete="username"
          />
          <PasswordField />
          <p className="auth-recovery">
            <Link href="/forgot-password">Forgot password?</Link>
          </p>
        </SaveForm>
      </div>
    </AuthShell>
  );
}
