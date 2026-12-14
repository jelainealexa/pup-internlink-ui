"use client";
import { createClient } from "@supabase/supabase-js";
import { useState, type FormEvent } from "react";

export default function AuthCheck() {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    event.currentTarget.reset();
    setBusy(true);
    setMessage("Checking Supabase...");
    try {
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
      if (!url || !key?.startsWith("sb_publishable_")) {
        setMessage("Supabase is not configured.");
        return;
      }
      const client = createClient(url, key, {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
          detectSessionInUrl: false,
          storageKey: "internlink-auth-check",
        },
      });
      const { data, error } = await client.auth.signInWithPassword({
        email: String(form.get("email")).trim(),
        password: String(form.get("password")),
      });
      if (error || !data.user) {
        setMessage("Sign-in failed. Check your credentials or connection.");
        return;
      }
      try {
        const response = await fetch("/api/auth-check", {
          method: "POST",
          headers: { Authorization: "Bearer " + data.session.access_token },
          redirect: "error",
        });
        if (!response.ok) {
          setMessage(
            response.status === 403
              ? "Authenticated. Profile unavailable or inactive."
              : "Unable to verify the Supabase profile.",
          );
          return;
        }
        const { role } = await response.json();
        setMessage(
          role
            ? "Supabase verified your profile as " + role + "."
            : "Authenticated. Unknown role.",
        );
      } finally {
        const result = await client.auth.signOut({ scope: "local" });
        if (result.error)
          setMessage("Could not confirm sign-out. Session was not saved.");
      }
    } catch {
      setMessage("Supabase check failed. Check your connection.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main
      className="page"
      style={{ maxWidth: 480, margin: "10vh auto", padding: 24 }}
    >
      <h1>Supabase sign-in check</h1>
      <p>
        This checks your account and role, then signs out. The demo dashboard
        stays separate.
      </p>
      <form
        method="post"
        onSubmit={verify}
        style={{ display: "grid", gap: 16, marginBlock: 24 }}
      >
        <label>
          Email
          <input
            style={{ display: "block", width: "100%", padding: 12 }}
            name="email"
            type="email"
            autoComplete="username"
            required
          />
        </label>
        <label>
          Password
          <input
            style={{ display: "block", width: "100%", padding: 12 }}
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </label>
        <button
          style={{
            background: "#731829",
            color: "white",
            padding: 14,
            borderRadius: 8,
          }}
          disabled={busy}
        >
          Check sign-in
        </button>
      </form>
      <p role="status">{message}</p>
    </main>
  );
}
