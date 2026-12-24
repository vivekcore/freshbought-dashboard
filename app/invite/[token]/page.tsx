"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";

type Invite = { email: string; role: "staff" | "driver"; expires_at: string };

async function acceptInvite(token: string) {
  const response = await fetch("/api/backend/workers/invitations/accept", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token }),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok)
    throw new Error(result?.message ?? "Could not accept this invitation.");
}

export default function WorkerInvitePage() {
  const params = useParams<{ token: string }>();
  const token = params.token;
  const router = useRouter();
  const [invite, setInvite] = useState<Invite | null>(null);
  const [mode, setMode] = useState<"signup" | "signin">("signup");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const response = await fetch(
          `/api/backend/workers/invitations/lookup/${encodeURIComponent(token)}`,
          { cache: "no-store" },
        );
        const body = await response.json().catch(() => null);
        if (!response.ok)
          throw new Error(
            body?.message ?? "This invitation is no longer available.",
          );
        if (active) setInvite(body as Invite);
        const { data } = await authClient.getSession();
        if (data?.user) {
          if (data.user.email.toLowerCase() !== body.email.toLowerCase()) {
            if (active)
              setError(
                `You are signed in as ${data.user.email}. Sign out and use ${body.email} to accept this invitation.`,
              );
          } else if (data.user.emailVerified) {
            await acceptInvite(token);
            router.replace("/");
            router.refresh();
          } else if (active)
            router.replace(
              `/invite/${encodeURIComponent(token)}/verify?email=${encodeURIComponent(body.email)}`,
            );
        }
      } catch (e) {
        if (active)
          setError(
            e instanceof Error
              ? e.message
              : "Could not validate this invitation.",
          );
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [router, token]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!invite) return;
    setBusy(true);
    setError("");
    try {
      if (mode === "signup") {
        if (password.length < 8)
          throw new Error("Use a password with at least 8 characters.");
        if (password !== confirmPassword)
          throw new Error("Your passwords don’t match.");
        const result = await authClient.signUp.email({
          name: name.trim(),
          email: invite.email,
          password,
          callbackURL: `${window.location.origin}/invite/${encodeURIComponent(token)}/verify?email=${encodeURIComponent(invite.email)}`,
        });
        if (result.error)
          throw new Error(
            result.error.message ?? "Could not create your account.",
          );
        router.replace(
          `/invite/${encodeURIComponent(token)}/verify?email=${encodeURIComponent(invite.email)}`,
        );
      } else {
        const result = await authClient.signIn.email({
          email: invite.email,
          password,
          callbackURL: `${window.location.origin}/`,
        });
        if (result.error) {
          if (result.error.code === "EMAIL_NOT_VERIFIED") {
            router.replace(
              `/invite/${encodeURIComponent(token)}/verify?email=${encodeURIComponent(invite.email)}`,
            );
            return;
          }
          throw new Error(result.error.message ?? "Could not sign in.");
        }
        await acceptInvite(token);
        router.replace("/");
        router.refresh();
      }
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Could not continue with this invitation.",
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
        callbackURL: `${window.location.origin}/invite/${encodeURIComponent(token)}`,
      });
      if (result.error)
        throw new Error(
          result.error.message ?? "Could not continue with Google.",
        );
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not continue with Google.",
      );
      setBusy(false);
    }
  }

  const roleText = invite?.role === "driver" ? "Delivery team" : "Staff team";
  return (
    <main className="worker-invite-page">
      <div className="worker-invite-card">
        <div className="worker-brand">
          <span className="worker-brand-mark">✳</span>
          <span>
            freshbought<small>TEAM WORKSPACE</small>
          </span>
        </div>
        {loading ? (
          <p className="worker-invite-loading">Checking your invitation…</p>
        ) : invite ? (
          <>
            <p className="worker-eyebrow">TEAM INVITATION</p>
            <h1>Join FreshBought</h1>
            <p className="worker-invite-copy">
              You’ve been invited to the <strong>{roleText}</strong> as{" "}
              <strong>{invite.email}</strong>. Create an account or sign in with
              this email to accept. Google sign-in must use this same email.
            </p>
            {error && (
              <p className="worker-login-error" role="alert">
                {error}
              </p>
            )}
            <div className="worker-invite-mode">
              <button
                type="button"
                className={mode === "signup" ? "is-active" : ""}
                onClick={() => {
                  setMode("signup");
                  setError("");
                }}
              >
                Create account
              </button>
              <button
                type="button"
                className={mode === "signin" ? "is-active" : ""}
                onClick={() => {
                  setMode("signin");
                  setError("");
                }}
              >
                I have an account
              </button>
            </div>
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
              <span>or continue with email</span>
            </div>
            <form
              className="worker-login-form"
              onSubmit={(e) => void submit(e)}
            >
              {mode === "signup" && (
                <label>
                  Full name
                  <input
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </label>
              )}
              <label>
                Invited email
                <input type="email" value={invite.email} readOnly />
              </label>
              <label>
                Password
                <input
                  type="password"
                  autoComplete={
                    mode === "signup" ? "new-password" : "current-password"
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={8}
                  required
                />
              </label>
              {mode === "signup" && (
                <label>
                  Confirm password
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                  />
                </label>
              )}
              <button disabled={busy}>
                {busy
                  ? "Please wait…"
                  : mode === "signup"
                    ? "Create account and verify email"
                    : "Sign in and accept invitation"}
              </button>
            </form>
            <p className="worker-invite-footnote">
              Your email must be verified before the worker role is added. This
              invitation is single-use and expires{" "}
              {new Date(invite.expires_at).toLocaleString()}.
            </p>
          </>
        ) : (
          <>
            <p className="worker-eyebrow">INVITATION UNAVAILABLE</p>
            <h1>This invite can’t be used</h1>
            <p className="worker-invite-copy">
              {error ||
                "This invitation is invalid, expired, or has already been accepted."}
            </p>
            <a className="worker-invite-back" href="/login">
              Go to team sign in
            </a>
          </>
        )}
      </div>
    </main>
  );
}
