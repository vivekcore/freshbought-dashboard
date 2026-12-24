"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export default function WorkerLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    void authClient
      .getSession()
      .then(({ data }) => {
        if (data?.user) router.replace("/");
      })
      .catch(() => {});
  }, [router]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await authClient.signIn.email({
        email: email.trim(),
        password,
        rememberMe: true,
        callbackURL: `${window.location.origin}/`,
      });
      if (result.error)
        throw new Error(result.error.message || "Could not sign in.");
      router.replace("/");
      router.refresh();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Could not sign in. Check your details and try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function signInWithGoogle() {
    setBusy(true);
    setError("");
    try {
      const result = await authClient.signIn.social({
        provider: "google",
        callbackURL: `${window.location.origin}/`,
      });
      if (result.error)
        throw new Error(
          result.error.message || "Could not sign in with Google.",
        );
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not sign in with Google.",
      );
      setBusy(false);
    }
  }

  return (
    <main className="worker-login-page">
      <section className="worker-login-aside">
        <div>
          <div className="worker-brand">
            <span className="worker-brand-mark">✳</span>
            <span>
              freshbought<small>TEAM WORKSPACE</small>
            </span>
          </div>
          <h1>Good food starts with a great team.</h1>
          <p>
            A private workspace for FreshBought staff, administrators, and
            delivery teams.
          </p>
        </div>
        <small>Authorized team members only</small>
      </section>
      <section className="worker-login-card-wrap">
        <div className="worker-login-card">
          <p className="worker-eyebrow">TEAM SIGN IN</p>
          <h2>Welcome back</h2>
          <p>Sign in with your existing FreshBought team account.</p>
          {error && (
            <div className="worker-login-error" role="alert">
              {error}
            </div>
          )}
          <button
            className="worker-google-button"
            type="button"
            onClick={() => void signInWithGoogle()}
            disabled={busy}
          >
            <span className="worker-google-mark" aria-hidden="true">
              G
            </span>
            {busy ? "Connecting to Google…" : "Continue with Google"}
          </button>
          <div className="worker-login-divider">
            <span>or sign in with email</span>
          </div>
          <form className="worker-login-form" onSubmit={(e) => void submit(e)}>
            <label>
              Work email
              <input
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </label>
            <label>
              Password
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </label>
            <button disabled={busy}>
              {busy ? "Signing in…" : "Sign in to workspace"}
            </button>
          </form>
          <div className="worker-login-note">
            Access is checked against your FreshBought role and permissions
            after sign-in. Google works for existing members and invitees with
            an active invitation. Contact an administrator if you need an
            account or role update.
          </div>
        </div>
      </section>
    </main>
  );
}
