"use client";
import Link from "next/link";
import { useState } from "react";
import { StudentActivation, type ActivationCommand } from "./AccountAccess";
import { AuthShell } from "./AuthShell";

async function access(command: ActivationCommand, requestId: string) {
  const response = await fetch("/api/student-activation", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": requestId,
    },
    body: JSON.stringify(command),
    redirect: "error",
    cache: "no-store",
  });
  if (response.status === 503)
    throw Error(
      "Activation could not be confirmed. Try signing in or contact your Faculty Adviser.",
    );
  if (!response.ok)
    throw Error(
      "Check your student number, registered email and temporary password. Contact your adviser if it has expired.",
    );
  const result = await response.json();
  if (
    command.type === "account.verify-activation"
      ? result.verified !== true
      : result.activated !== true
  )
    throw Error("Could not confirm account status.");
  return "";
}
export function HostedActivation() {
  const [complete, setComplete] = useState(false);
  return (
    <AuthShell
      title="Activate Account"
      logoSrc="/brand/signup-logo.png"
      animateLogo
    >
      {complete ? (
        <p role="status">Account activated. Sign in using your new password.</p>
      ) : (
        <StudentActivation
          access={access}
          onComplete={() => setComplete(true)}
        />
      )}
      <p className="auth-secondary">
        <Link href="/">Return to sign in</Link>
      </p>
    </AuthShell>
  );
}
