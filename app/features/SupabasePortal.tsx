"use client";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  useCallback,
  useState,
  useEffect,
  useRef,
  type FormEvent,
} from "react";
import { AuthShell } from "./AuthShell";
import Link from "next/link";
import { HostedActivation } from "./HostedActivation";
import { PasswordField } from "./AccountAccess";
import { passwordPolicy } from "../lib/updates";
import { roleMap } from "../lib/authMapping";
import type { Role } from "../lib/domain";
import { useRouter, usePathname } from "next/navigation";
import { createContext, type ReactNode } from "react";
export const PortalSession = createContext<{
  token: string;
  name: string;
  role: Role;
  logout: () => Promise<void>;
} | null>(null);

const storageKey = "intrack-portal-v1";
function connect(persist: boolean) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (
    url !== "https://ioeakvlajwsouwtdbcoh.supabase.co" ||
    !key?.startsWith("sb_publishable_")
  )
    throw Error("Configuration");
  return createClient(url, key, {
    auth: {
      persistSession: persist,
      storage: persist ? window.sessionStorage : undefined,
      storageKey: persist ? storageKey : "intrack-code",
      detectSessionInUrl: false,
      autoRefreshToken: persist,
    },
  });
}

type Screen =
  "Sign in" | "Forgot password" | "Reset password" | "Accept invitation";
export function SupabasePortal({ children }: { children: ReactNode }) {
  const router = useRouter(),
    pathname = usePathname();
  const [screen, setScreen] = useState<Screen>("Sign in");
  const [verified, setVerified] = useState<{
    role: Role;
    name: string;
    token: string;
  } | null>(null);
  const [busy, setBusy] = useState(true);
  const [notice, setNotice] = useState("");
  const client = useRef<SupabaseClient | null>(null);
  const generation = useRef(0);
  const processing = useRef(false);
  function cancelVerification() {
    generation.current += 1;
  }
  const clearSession = useCallback(async () => {
    const auth = client.current?.auth;
    if (!auth) return;
    try {
      const { error } = await auth.signOut({ scope: "local" });
      if (error) throw error;
    } catch {
      await auth.stopAutoRefresh();
      sessionStorage.removeItem(storageKey);
      throw Error("Remote sign-out unconfirmed");
    }
  }, []);
  const verify = useCallback(async () => {
    const current = ++generation.current;
    const auth = client.current?.auth;
    if (!auth) return;
    try {
      const { data, error } = await auth.getSession();
      if (error) throw error;
      if (current !== generation.current) return;
      if (!data.session) {
        setVerified(null);
        return;
      }
      const token = data.session.access_token;
      const res = await fetch("/api/auth-check", {
        method: "POST",
        redirect: "error",
        headers: { Authorization: "Bearer " + token },
      });
      if (current !== generation.current) return;
      if (res.status === 401 || res.status === 403) {
        setVerified(null);
        setNotice(
          "Access denied. Check activation and account status with your administrator.",
        );
        await clearSession();
        return;
      }
      if (!res.ok) throw Error();
      const { role } = await res.json();
      if (typeof role !== "string" || !Object.hasOwn(roleMap, role))
        throw Error();
      if (current === generation.current) {
        setVerified({
          role: role as Role,
          token,
          name: data.session.user.email ?? role,
        });
        setNotice("");
      }
    } catch {
      if (current === generation.current) {
        setVerified(null);
        setNotice(
          "Unable to verify your profile. Check your connection and retry.",
        );
      }
    } finally {
      if (current === generation.current) setBusy(false);
    }
  }, [clearSession]);
  useEffect(() => {
    let active = true;
    const refresh = () => {
      if (active && !processing.current) void verify();
    };
    const init = async () => {
      try {
        const supabase = (client.current ??= connect(true));
        supabase.auth.startAutoRefresh();
        await verify();
      } catch {
        if (active) {
          setBusy(false);
          setNotice("Supabase configuration or browser storage unavailable.");
        }
      }
    };
    void Promise.resolve().then(() => {
      if (active) void init();
    });
    const timer = setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      cancelVerification();
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      void client.current?.auth.stopAutoRefresh();
    };
  }, [verify]);
  function change(next: Screen) {
    setScreen(next);
    setNotice("");
  }
  async function logout() {
    processing.current = true;
    generation.current++;
    setBusy(true);
    setVerified(null);
    change("Sign in");
    try {
      await clearSession();
    } catch {
      sessionStorage.removeItem(storageKey);
      setNotice(
        "Local session cleared. Remote sign-out could not be confirmed.",
      );
    } finally {
      processing.current = false;
      setBusy(false);
    }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || processing.current || !client.current) return;
    processing.current = true;
    cancelVerification();
    const form = new FormData(event.currentTarget);
    const value = (key: string) => String(form.get(key) ?? "");
    const email = value("email").trim(),
      password = value("password");
    setBusy(true);
    setNotice("");
    try {
      if (screen === "Sign in") {
        const login = await client.current.auth.signInWithPassword({
          email,
          password,
        });
        if (login.error) {
          setNotice(
            "Sign-in failed. Check your email and password or try again later.",
          );
          return;
        }
        await verify();
        return;
      }
      if (screen === "Forgot password") {
        const response = await client.current.auth.resetPasswordForEmail(email);
        if (response.error) throw response.error;
        change("Reset password");
        setNotice("If eligible, check your email for the recovery code.");
        return;
      }
      try {
        passwordPolicy(password, value("confirmation"));
      } catch {
        setNotice(
          "Use matching passwords of 8 to 128 characters with a letter and a number.",
        );
        return;
      }
      const temporary = connect(false).auth;
      const result = await temporary.verifyOtp({
        email,
        token: value("code").trim(),
        type: screen === "Reset password" ? "recovery" : "invite",
      });
      if (result.error || !result.data.session) {
        setNotice("The code is invalid or expired.");
        return;
      }
      try {
        const updated = await temporary.updateUser({ password });
        if (updated.error) throw updated.error;
      } finally {
        const ended = await temporary.signOut({ scope: "global" });
        if (ended.error) throw ended.error;
      }
      change("Sign in");
      setNotice(
        "Password set. Sign in to check profile access. Pending profiles still need administrator approval.",
      );
    } catch {
      setNotice(
        "Could not confirm this request. Check your connection and request a new code if needed.",
      );
    } finally {
      processing.current = false;
      setBusy(false);
    }
  }
  const dashboard =
    pathname === "/dashboard" || pathname.startsWith("/dashboard/");
  useEffect(() => {
    if (verified && !dashboard) router.replace("/dashboard");
  }, [verified, dashboard, router]);
  if (verified)
    return dashboard ? (
      <PortalSession.Provider value={{ ...verified, logout }}>
        <div className="application">{children}</div>
      </PortalSession.Provider>
    ) : (
      <p role="status">Opening workspace...</p>
    );
  if (pathname === "/activate") return <HostedActivation />;
  const code = screen === "Reset password" || screen === "Accept invitation";
  return (
    <AuthShell title={screen} logoSrc="/brand/signup-logo.png" animateLogo>
      {notice && (
        <p role="status" className="prototype-message">
          {notice}
        </p>
      )}
      <form
        key={screen}
        method="post"
        onSubmit={submit}
        style={{ display: "grid", gap: 16 }}
      >
        <label className="field">
          Email address
          <input
            type="email"
            required
            name="email"
            autoComplete="username"
            maxLength={150}
          />
        </label>
        {code && (
          <label className="field">
            Email code
            <input
              required
              name="code"
              autoComplete="one-time-code"
              maxLength={128}
            />
          </label>
        )}
        {screen !== "Forgot password" && <PasswordField newCredential={code} />}
        {code && (
          <PasswordField
            name="confirmation"
            label="Confirm password"
            newCredential
          />
        )}
        <button className="button primary" disabled={busy}>
          {busy
            ? "Please wait..."
            : screen === "Forgot password"
              ? "Send recovery code"
              : code
                ? "Set password"
                : "Sign in"}
        </button>
        {screen === "Sign in" ? (
          <>
            <button
              disabled={busy}
              type="button"
              onClick={() => change("Forgot password")}
            >
              Forgot password?
            </button>
            <p className="auth-secondary">
              First time here?{" "}
              <Link href="/activate">Activate your account</Link>
            </p>
            <button
              disabled={busy}
              type="button"
              onClick={() => change("Accept invitation")}
            >
              Accept invitation
            </button>
          </>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => change("Sign in")}
          >
            Back to sign in
          </button>
        )}
      </form>
    </AuthShell>
  );
}
