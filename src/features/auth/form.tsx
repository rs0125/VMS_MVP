"use client";
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useSession } from "./session";
import { AccountLayout } from "./account-layout";
import { api, explanation } from "../api";
function ResetLayout({ children }: { children: ReactNode }) {
  const { session, error } = useSession({ optional: true });
  return (
    <AccountLayout pending={!session && !error} session={session}>
      {children}
    </AccountLayout>
  );
}
const titles = {
  login: "Sign in",
  signup: "Create account",
  forgot: "Send reset link",
  reset: "Set new password",
  verify: "Continue verification",
};
export function AuthForm({
  mode,
  demo = false,
  next = "/app",
  hash,
  type,
}: {
  mode: keyof typeof titles;
  demo?: boolean;
  next?: string;
  hash?: string;
  type?: string;
}) {
  const [busy, setBusy] = useState(false),
    [sent, setSent] = useState(false),
    [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const invalidLink =
    mode === "verify" && (!hash || !["email", "signup", "recovery"].includes(type || ""));
  const suffix = "?next=" + encodeURIComponent(next);
  async function submit(op: string, password?: FormDataEntryValue | null) {
    setBusy(true);
    setError("");
    try {
      const result = await api<{ next?: string }>(op, { email, password, next, hash, type });
      if (result.next) location.assign(result.next);
      else setSent(true);
    } catch (e) {
      setError(explanation(e));
    } finally {
      setBusy(false);
    }
  }
  const Layout = mode === "reset" ? ResetLayout : AccountLayout;
  return (
    <Layout>
      <h1>
        {sent ? "Check your email" : invalidLink ? "Invalid verification link" : titles[mode]}
      </h1>
      {demo && <p>Use your demo staff account. Enter fictional visitor details only.</p>}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {invalidLink ? (
        <p>
          Open the complete link from your email. Sign in to request another verification email.
        </p>
      ) : sent ? (
        <p role="status">
          Follow the link in your inbox to{" "}
          {mode === "forgot" ? "reset your password" : "verify your email"}. Check spam if it hasn’t
          arrived.
        </p>
      ) : (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            submit(mode, new FormData(e.currentTarget).get("password"));
          }}
        >
          {mode === "forgot" && <p>Enter your work email to get a password reset link.</p>}
          {mode === "signup" && <p>Verify your work email to set up a gate or join your team.</p>}
          {mode !== "reset" && mode !== "verify" && (
            <label>
              Work email
              <input
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value.trim())}
              />
            </label>
          )}
          {mode !== "forgot" && mode !== "verify" && (
            <div className="password-field">
              <label htmlFor="auth-password">
                {mode === "reset" ? "New password" : "Password"}
              </label>
              {!demo && mode === "login" && (
                <Link href={"/forgot-password" + suffix}>Forgot password?</Link>
              )}
              <input
                aria-describedby={mode === "login" ? undefined : "password-hint"}
                id="auth-password"
                name="password"
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                type="password"
                required
                minLength={mode === "login" ? 1 : 8}
                maxLength={128}
              />
              {mode !== "login" && <small id="password-hint">At least 8 characters.</small>}
            </div>
          )}
          {mode === "verify" && <p>Continue to confirm your email link on this device.</p>}
          <button disabled={busy}>{busy ? "Please wait…" : titles[mode]}</button>
        </form>
      )}
      {!demo && (sent || (mode === "login" && email && error)) && (
        <button
          disabled={busy}
          className="secondary"
          onClick={() => submit(mode === "forgot" ? "forgot" : "resend")}
        >
          {mode === "forgot" ? "Resend reset email" : "Resend verification email"}
        </button>
      )}
      {!demo && (
        <div className="account-links">
          {mode === "login" ? (
            <p>
              New here? <Link href={"/signup" + suffix}>Create an account</Link>
            </p>
          ) : (
            <Link href={"/login" + suffix}>Sign in</Link>
          )}
          {(mode === "reset" || (mode === "verify" && (invalidLink || error))) && (
            <Link href={"/forgot-password" + suffix}>Forgot password?</Link>
          )}
        </div>
      )}
    </Layout>
  );
}
