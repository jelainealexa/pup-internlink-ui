"use client";
import Link from "next/link";
import { useId, useState } from "react";
import { useSearchParams } from "next/navigation";
import { passwordPolicy } from "../lib/updates";
import { useApp } from "../components/AppProvider";
import { Field, SaveForm, text, ActionButton } from "../components/ui";
import { AuthShell } from "./AuthShell";

export function PasswordField({
  label = "Password",
  name = "password",
  newCredential = false,
}: {
  label?: string;
  name?: string;
  newCredential?: boolean;
}) {
  const id = useId(),
    [visible, setVisible] = useState(false);
  return (
    <div className="field">
      <label htmlFor={id}>{label} *</label>
      <div className="password-input">
        <input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          required
          minLength={newCredential ? 8 : undefined}
          maxLength={128}
          autoComplete={newCredential ? "new-password" : "current-password"}
        />
        <button
          className="password-toggle"
          type="button"
          aria-pressed={visible}
          aria-controls={id}
          onClick={() => setVisible(!visible)}
        >
          <svg
            viewBox="0 0 24 24"
            width="20"
            height="20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            focusable="false"
          >
            {visible ? (
              <>
                <path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.2A11 11 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3 3.7M6.5 6.5A18 18 0 0 0 2 12s4 7 10 7a11 11 0 0 0 5.5-1.5" />
              </>
            ) : (
              <>
                <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z" />
                <circle cx="12" cy="12" r="3" />
              </>
            )}
          </svg>
          <span className="visually-hidden">
            {visible ? "Hide" : "Show"} {label.toLowerCase()}
          </span>
        </button>
      </div>
    </div>
  );
}
export function AccountAccess({
  mode,
}: {
  mode: "activate" | "forgot" | "reset";
}) {
  const { service, account, logout } = useApp(),
    query = useSearchParams();
  const [link, setLink] = useState(""),
    [complete, setComplete] = useState(false);
  const title =
    mode === "activate"
      ? "Activate Account"
      : mode === "forgot"
        ? "Forgot Password"
        : "Reset Password";
  return (
    <AuthShell
      title={title}
      logoSrc={mode !== "reset" ? "/brand/signup-logo.png" : undefined}
      animateLogo={mode !== "reset"}
    >
      {complete ? (
        <>
          <p role="status">
            {mode === "activate"
              ? "Existing pre-registered account activated."
              : "Password reset."}{" "}
            Sign in using your new credentials.
          </p>
          {account && (
            <ActionButton action={logout}>
              Log out of the current account
            </ActionButton>
          )}
          <p className="auth-secondary">
            <Link href="/">Return to sign in</Link>
          </p>
        </>
      ) : mode === "activate" ? (
        <StudentActivation
          access={(command, id) => service.access(command, id)}
          onComplete={() => setComplete(true)}
        />
      ) : (
        <SaveForm
          authentication
          footer={
            <p className="auth-secondary">
              <Link href="/">Return to sign in</Link>
            </p>
          }
          submit={
            mode === "forgot" ? "Create Password Reset Link" : "Reset Password"
          }
          save={async (data) => {
            const email = text(data, "email");
            if (mode === "forgot") {
              const token = await service.access(
                { type: "password.request", email },
                crypto.randomUUID(),
              );
              setLink(
                `/reset-password?token=${encodeURIComponent(token)}&email=${encodeURIComponent(email)}`,
              );
              return;
            }
            const password = String(data.get("password") ?? ""),
              confirmPassword = String(data.get("confirmPassword") ?? ""),
              token = text(data, "token");
            await service.access(
              {
                type: "password.reset",
                token,
                email,
                password,
                confirmPassword,
              },
              crypto.randomUUID(),
            );
            setComplete(true);
          }}
        >
          {mode !== "forgot" && (
            <Field
              label="Demonstration reset code"
              name="token"
              value={query.get("token") ?? ""}
            />
          )}
          <Field
            label="Registered email address"
            name="email"
            type="email"
            value={query.get("email") ?? ""}
          />
          {mode !== "forgot" && (
            <>
              <PasswordField label="New Password" newCredential />
              <PasswordField
                label="Confirm New Password"
                name="confirmPassword"
                newCredential
              />
              <p>Use 8–128 characters including a letter and a number.</p>
            </>
          )}
        </SaveForm>
      )}
      {link && (
        <p role="status">
          No email was sent. <Link href={link}>Open password reset link</Link>
        </p>
      )}
    </AuthShell>
  );
}

export type ActivationCommand = Extract<
  import("../lib/domain").AccessCommand,
  { type: "account.verify-activation" | "account.activate" }
>;
export function StudentActivation({
  access,
  onComplete,
}: {
  access: (command: ActivationCommand, id: string) => Promise<string>;
  onComplete: () => void;
}) {
  const query = useSearchParams();
  const [activation, setActivation] = useState<
    | { step: "credentials" }
    | { step: "password"; studentNumber: string; email: string; token: string }
    | {
        step: "profile";
        studentNumber: string;
        email: string;
        token: string;
        password: string;
      }
  >({ step: "credentials" });
  return (
    <section aria-label="Account activation">
      <p aria-live="polite">
        Step{" "}
        {activation.step === "credentials"
          ? 1
          : activation.step === "password"
            ? 2
            : 3}{" "}
        of 3
      </p>
      {activation.step === "credentials" && (
        <SaveForm
          success=""
          submit="Continue"
          save={async (data) => {
            const credentials = {
              studentNumber: text(data, "studentNumber"),
              email: text(data, "email"),
              token: String(data.get("defaultPassword") ?? ""),
            };
            await access(
              { type: "account.verify-activation", ...credentials },
              crypto.randomUUID(),
            );
            setActivation({ ...credentials, step: "password" });
          }}
        >
          <Field label="Student Number" name="studentNumber" />
          <Field
            label="Email Address"
            name="email"
            type="email"
            value={query.get("email") ?? ""}
          />
          <PasswordField label="Default Password" name="defaultPassword" />
          <p>Use the temporary password provided by your Faculty Adviser.</p>
        </SaveForm>
      )}
      {activation.step === "password" && (
        <SaveForm
          success=""
          submit="Continue"
          save={async (data) => {
            const password = String(data.get("password") ?? "");
            if (password === activation.token)
              throw new Error(
                "Choose a password different from your default password.",
              );
            passwordPolicy(password, String(data.get("confirmPassword") ?? ""));
            setActivation({ ...activation, step: "profile", password });
          }}
        >
          <h2>Set Password</h2>
          <PasswordField newCredential />
          <PasswordField
            label="Confirm Password"
            name="confirmPassword"
            newCredential
          />
          <p>Use 8–128 characters including a letter and a number.</p>
        </SaveForm>
      )}
      {activation.step === "profile" && (
        <SaveForm
          success=""
          submit="Activate Account"
          save={async (data) => {
            await access(
              {
                type: "account.activate",
                studentNumber: activation.studentNumber,
                email: activation.email,
                token: activation.token,
                password: activation.password,
                confirmPassword: activation.password,
                firstName: text(data, "firstName") || undefined,
                lastName: text(data, "lastName") || undefined,
              },
              crypto.randomUUID(),
            );
            setActivation({ step: "credentials" });
            onComplete();
          }}
        >
          <h2>Update Information</h2>
          <p>
            {activation.studentNumber} &middot; {activation.email}
          </p>
          <p>
            Enter a name correction or leave both fields blank to keep your
            registered name.
          </p>
          <Field label="First name" name="firstName" required={false} />
          <Field label="Last name" name="lastName" required={false} />
        </SaveForm>
      )}
      {activation.step !== "credentials" && (
        <button
          type="button"
          className="secondary-action"
          onClick={() => setActivation({ step: "credentials" })}
        >
          Start over
        </button>
      )}
    </section>
  );
}
