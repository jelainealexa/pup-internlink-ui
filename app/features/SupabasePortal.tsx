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
export const startPages = {
  "/dashboard": "Dashboard",
  "/dashboard/placements": "Placements",
  "/dashboard/settings": "Account settings",
};
function displaySettings(input: unknown) {
  const value = input as Record<string, unknown> | null;
  const landing = value?.landing;
  return {
    landing:
      typeof landing === "string" && Object.hasOwn(startPages, landing)
        ? landing
        : "/dashboard",
    compact: value?.compact === true,
    large: value?.large === true,
    reduced: value?.reduced === true,
  };
}
type DisplaySettings = ReturnType<typeof displaySettings>;
export const PortalSession = createContext<{
  token: string;
  name: string;
  displayName?: string;
  role: Role;
  display: DisplaySettings;
  saveDisplay: (value: DisplaySettings) => Promise<void>;
  changeEmail: (current: string, email: string) => Promise<void>;
  logout: () => Promise<void>;
  changePassword: (
    current: string,
    password: string,
    confirmation: string,
  ) => Promise<void>;
} | null>(null);

const storageKey = "intrack-portal-v1";
function connect(temporary = false) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (
    url !== "https://ioeakvlajwsouwtdbcoh.supabase.co" ||
    !key?.startsWith("sb_publishable_")
  )
    throw Error("Configuration");
  return createClient(url, key, {
    auth: {
      persistSession: !temporary,
      storage: temporary ? undefined : window.sessionStorage,
      storageKey: temporary ? "intrack-password-check" : storageKey,
      detectSessionInUrl: false,
      autoRefreshToken: !temporary,
    },
  });
}

type Screen = "Sign in" | "Forgot password";
function PortalLogin({ children }: { children: ReactNode }) {
  const router = useRouter(),
    pathname = usePathname();
  const [screen, setScreen] = useState<Screen>("Sign in");
  const [verified, setVerified] = useState<{
    role: Role;
    name: string;
    displayName?: string;
    token: string;
    display: DisplaySettings;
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
      const checkRole = () =>
        fetch("/api/auth-check", {
          method: "POST",
          redirect: "error",
          headers: { Authorization: "Bearer " + token },
        });
      let res = await checkRole();
      if (res.status === 503 && current === generation.current)
        res = await checkRole();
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
      const { role, displayName } = await res.json();
      if (typeof role !== "string" || !Object.hasOwn(roleMap, role))
        throw Error();
      if (current === generation.current) {
        setVerified({
          role: role as Role,
          token,
          name: data.session.user.email ?? role,
          displayName:
            typeof displayName === "string" ? displayName : undefined,
          display: displaySettings(
            data.session.user.user_metadata?.intrack_preferences,
          ),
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
        const supabase = (client.current ??= connect());
        supabase.auth.startAutoRefresh();
        await verify();
      } catch {
        if (active) {
          setBusy(false);
          setNotice(
            "Sign-in unavailable. Check that browser storage is enabled and try again.",
          );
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
      const response = await recoveryAuth().resetPasswordForEmail(email, {
        redirectTo: window.location.origin + "/reset-password",
      });
      if (response.error) throw response.error;
      setNotice(
        "If the address is registered, check your email and open the reset link in this browser.",
      );
    } catch {
      setNotice(
        "Could not confirm this request. Check your connection and request a new link if needed.",
      );
    } finally {
      processing.current = false;
      setBusy(false);
    }
  }
  async function saveDisplay(value: DisplaySettings) {
    if (!verified || !client.current || processing.current) throw Error("busy");
    processing.current = true;
    cancelVerification();
    try {
      const auth = client.current.auth;
      if (
        (await auth.getSession()).data.session?.access_token !== verified.token
      )
        throw Error("session");
      const display = displaySettings(value);
      const result = await auth.updateUser({
        data: { intrack_preferences: display },
      });
      if (result.error || !result.data.user) throw Error("save");
      setVerified((prev) =>
        prev?.token === verified.token ? { ...prev, display } : prev,
      );
    } finally {
      processing.current = false;
    }
  }
  async function changeCredential(
    current: string,
    change: { password: string; confirmation: string } | { email: string },
  ) {
    if (!verified || !client.current || processing.current || !current)
      throw Error("busy");
    let message = "Password changed. Sign in again.";
    if ("password" in change) {
      passwordPolicy(change.password, change.confirmation);
      if (current === change.password) throw Error("different");
    } else if (
      change.email === verified.name.toLowerCase() ||
      change.email.length > 150 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(change.email)
    )
      throw Error("email");
    processing.current = true;
    cancelVerification();
    let changed = false,
      revoked = false;
    try {
      const {
        data: { session },
      } = await client.current.auth.getSession();
      if (!session?.user.email || session.access_token !== verified.token)
        throw Error("session");
      // Reauthenticate in memory so a failed check never replaces the portal session.
      const check = connect(true).auth;
      const proof = await check.signInWithPassword({
        email: session.user.email,
        password: current,
      });
      if (proof.error || !proof.data.session) throw Error("verify");
      try {
        if (proof.data.user.id !== session.user.id) throw Error("session");
        const allowed = await fetch("/api/auth-check", {
          method: "POST",
          headers: {
            Authorization: "Bearer " + proof.data.session.access_token,
          },
          redirect: "error",
        });
        if (!allowed.ok || (await allowed.json()).role !== verified.role)
          throw Error("session");
        const result =
          "password" in change
            ? await check.updateUser({
                password: change.password,
                current_password: current,
              })
            : await check.updateUser(
                { email: change.email },
                { emailRedirectTo: window.location.origin },
              );
        if (result.error || !result.data.user) throw Error("update");
        if ("email" in change)
          message =
            result.data.user.email === change.email
              ? "Email changed. Sign in again."
              : "Email change requested. Follow the confirmation instructions sent to your inboxes before using the new address.";
        changed = true;
      } finally {
        try {
          const result = await check.signOut({
            scope: changed ? "global" : "local",
          });
          revoked = !result.error;
        } catch {
          revoked = false;
        }
      }
      if (changed) {
        try {
          const channel = new BroadcastChannel("intrack-account-signout");
          channel.postMessage(session.user.id);
          channel.close();
        } catch {}
        await logout();
        setNotice(
          revoked ? message : message + " Other sessions may still be active.",
        );
      }
    } finally {
      processing.current = false;
    }
  }
  useEffect(() => {
    if (!verified || typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel("intrack-account-signout");
    channel.onmessage = async (event) => {
      const { data } = await client.current!.auth.getSession();
      if (data.session && data.session.user.id === event.data) {
        cancelVerification();
        setVerified(null);
        await clearSession().catch(() => {});
        setNotice("Your login details changed. Sign in again.");
      }
    };
    return () => channel.close();
  }, [verified, clearSession]);
  const dashboard =
    pathname === "/dashboard" || pathname.startsWith("/dashboard/");
  useEffect(() => {
    if (verified && !dashboard) router.replace(verified.display.landing);
  }, [verified, dashboard, router]);
  if (verified)
    return dashboard ? (
      <PortalSession.Provider
        value={{
          ...verified,
          logout,
          saveDisplay,
          changePassword: (current, password, confirmation) =>
            changeCredential(current, { password, confirmation }),
          changeEmail: (current, email) => changeCredential(current, { email }),
        }}
      >
        <div
          className={`application ${verified.display.large ? "larger-text" : ""} ${verified.display.reduced ? "reduced-motion" : ""} ${verified.display.compact ? "compact-tables" : ""}`}
        >
          {children}
        </div>
      </PortalSession.Provider>
    ) : (
      <p role="status">Opening workspace...</p>
    );
  if (pathname === "/activate") return <HostedActivation />;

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
          {screen === "Forgot password"
            ? "Registered Email Address"
            : "Email address"}
          <input
            type="email"
            required
            name="email"
            autoComplete="username"
            maxLength={150}
          />
        </label>
        {screen === "Sign in" && <PasswordField />}
        <button className="button primary" disabled={busy}>
          {busy
            ? "Please wait..."
            : screen === "Forgot password"
              ? "Send Password Reset Link"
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
// Only the PKCE verifier must survive the trip to the email inbox.
function recoveryAuth() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (
    url !== "https://ioeakvlajwsouwtdbcoh.supabase.co" ||
    !key?.startsWith("sb_publishable_")
  )
    throw Error("Configuration");
  const memory = new Map<string, string>();
  return createClient(url, key, {
    auth: {
      flowType: "pkce",
      storageKey: "intrack-recovery",
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: true,
      storage: {
        getItem(k) {
          return k.endsWith("-code-verifier")
            ? localStorage.getItem(k)
            : (memory.get(k) ?? null);
        },
        setItem(k, v) {
          if (k.endsWith("-code-verifier")) localStorage.setItem(k, v);
          else memory.set(k, v);
        },
        removeItem(k) {
          if (k.endsWith("-code-verifier")) localStorage.removeItem(k);
          else memory.delete(k);
        },
      },
    },
  }).auth;
}

function ResetLink() {
  const [message, setMessage] = useState("");
  const [ready, setReady] = useState(false);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const started = useRef(false);
  const auth = useRef<ReturnType<typeof recoveryAuth> | null>(null);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const code = new URL(location.href).searchParams.get("code");
    window.history.replaceState(null, "", "/reset-password");
    void (async () => {
      try {
        if (!code) throw Error();
        const temporary = recoveryAuth();
        const { data, error } = await temporary.exchangeCodeForSession(code);
        if (
          error ||
          !data.session ||
          !("redirectType" in data) ||
          data.redirectType !== "recovery"
        ) {
          if (data.session) await temporary.signOut({ scope: "local" });
          throw Error();
        }
        auth.current = temporary;
        setReady(true);
      } catch {
        setMessage(
          "This link is invalid or expired. Request a new link in this browser.",
        );
      }
    })();
  }, []);
  async function reset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!auth.current || busy) return;
    const form = new FormData(event.currentTarget),
      password = String(form.get("password") ?? "");
    try {
      passwordPolicy(password, String(form.get("confirmation") ?? ""));
    } catch {
      setMessage(
        "Use matching passwords of 8 to 128 characters with a letter and a number.",
      );
      return;
    }
    setBusy(true);
    try {
      const result = await auth.current.updateUser({ password });
      if (result.error) throw result.error;
      setDone(true);
      sessionStorage.removeItem(storageKey);
      setMessage("Password changed. Sign in with your new password.");
      const ended = await auth.current
        .signOut({ scope: "global" })
        .catch(() => null);
      if (!ended || ended.error)
        setMessage(
          "Password changed. Sign-out on other devices could not be confirmed.",
        );
      auth.current = null;
    } catch {
      setMessage(
        "Could not confirm the password change. Try again or request a new link.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <AuthShell title="Reset Password" logoSrc="/brand/signup-logo.png">
      <p role="status">
        {message ||
          (!ready
            ? "Checking reset link..."
            : "Use 8 to 128 characters with a letter and a number.")}
      </p>
      {ready && !done && (
        <form method="post" onSubmit={reset} className="functional-form">
          <PasswordField label="New Password" newCredential />
          <PasswordField
            label="Confirm New Password"
            name="confirmation"
            newCredential
          />
          <button disabled={busy} className="primary-action">
            Reset Password
          </button>
        </form>
      )}
      <p className="auth-secondary">
        <Link href="/">Return to sign in</Link>
      </p>
    </AuthShell>
  );
}

export function SupabasePortal({ children }: { children: ReactNode }) {
  const path = usePathname();
  return path === "/reset-password" ? (
    <ResetLink />
  ) : (
    <PortalLogin>{children}</PortalLogin>
  );
}
