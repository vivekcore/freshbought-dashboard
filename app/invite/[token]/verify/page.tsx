"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";

export default function VerifyWorkerInvitePage() {
  const params = useParams<{ token: string }>();
  const token = params.token;
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    setEmail(new URLSearchParams(window.location.search).get("email") ?? "");
  }, []);

  async function verify(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await authClient.emailOtp.verifyEmail({
        email,
        otp: code,
      });
      if (result.error)
        throw new Error(result.error.message ?? "Could not verify your email.");
      const response = await fetch("/api/backend/workers/invitations/accept", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(body?.message ?? "Could not accept the invitation.");
      router.replace("/");
      router.refresh();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not verify this invitation.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    if (!email) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await authClient.emailOtp.sendVerificationOtp({
        email,
        type: "email-verification",
      });
      if (result.error)
        throw new Error(result.error.message ?? "Could not send a new code.");
      setCode("");
      setNotice(`A new code was sent to ${email}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send a new code.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="worker-invite-page">
      <div className="worker-invite-card">
        <div className="worker-brand">
          <span className="worker-brand-mark">✳</span>
          <span>
            freshbought<small>TEAM WORKSPACE</small>
          </span>
        </div>
        <p className="worker-eyebrow">VERIFY YOUR EMAIL</p>
        <h1>Check your inbox</h1>
        <p className="worker-invite-copy">
          Enter the 6-digit code sent to{" "}
          <strong>{email || "your invited email"}</strong>. Your worker role
          will be added after verification.
        </p>
        {error && (
          <p className="worker-login-error" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className="worker-notice" role="status">
            {notice}
          </p>
        )}
        <form className="worker-login-form" onSubmit={(e) => void verify(e)}>
          <label>
            6-digit verification code
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              value={code}
              onChange={(e) =>
                setCode(e.target.value.replace(/\D/g, "").slice(0, 6))
              }
              required
            />
          </label>
          <button disabled={busy || !email}>
            {busy ? "Verifying…" : "Verify and join team"}
          </button>
        </form>
        <button
          className="worker-invite-resend"
          type="button"
          onClick={() => void resend()}
          disabled={busy || !email}
        >
          Resend verification code
        </button>
      </div>
    </main>
  );
}
