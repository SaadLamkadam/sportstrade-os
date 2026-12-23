"use client";

import { useState, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, KeyRound, LogOut, Mail, ShieldCheck, Sparkles, Trash2 } from "lucide-react";
import type { SaasBrowserClient } from "./client";

export type AuthMode = "signin" | "signup" | "otp" | "forgot" | "reset";

function passwordStrength(pw: string): "Weak" | "Good" | "Strong" {
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[A-Z]/.test(pw) && /[0-9]/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  return score >= 3 ? "Strong" : score >= 2 ? "Good" : "Weak";
}

export interface SaasAuthCardProps<TState extends { updatedAt?: number }> {
  client: SaasBrowserClient<TState>;
  appName: string;
  subtitle?: string;
  logo?: ReactNode;
  initialMode?: AuthMode;
  guestHref?: string;
  redirectAfterAuth?: string;
  onAuthenticated?: (result: { email: string; userId: string }) => Promise<void> | void;
}

/**
 * Drop-in, themeable multi-app Auth Card covering:
 * - Email + Password Sign-in & Sign-up (with strength indicator)
 * - In-page 6-digit Email OTP verification (PWA-safe)
 * - Forgot / Reset password recovery
 * - Google & Apple OAuth
 * - Offline Guest fallback when backend keys are absent
 */
export function SaasAuthCard<TState extends { updatedAt?: number }>({
  client,
  appName,
  subtitle = "Your local progress merges losslessly on sign-in.",
  logo,
  initialMode = "signin",
  guestHref = "/",
  redirectAfterAuth = "/",
  onAuthenticated,
}: SaasAuthCardProps<TState>) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const finishAuth = async (userEmail: string, userId: string) => {
    if (onAuthenticated) await onAuthenticated({ email: userEmail, userId });
    if (typeof window !== "undefined") window.location.href = redirectAfterAuth;
  };

  if (!client.isConfigured()) {
    return (
      <div className="rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface)] p-6 shadow-sm">
        <div className="flex items-center gap-2.5">
          {logo}
          <div>
            <h1 className="font-display text-2xl font-black text-[var(--ink)]">{appName} Account</h1>
            <p className="text-xs font-semibold text-[var(--ink-muted)]">{subtitle}</p>
          </div>
        </div>
        <div className="mt-5 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-2)] p-4 text-sm font-semibold text-[var(--ink-muted)]">
          <p className="flex items-center gap-1.5 font-black text-[var(--ink)]">
            <Sparkles size={15} className="text-[var(--brand-strong)]" /> Local offline mode active
          </p>
          <p className="mt-1 text-xs">
            Cloud auth keys aren&apos;t configured in this environment, so your data stays safely on this device.
          </p>
          <a
            href={guestHref}
            className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-[var(--radius-sm)] bg-[var(--brand-strong)] px-4 py-2 text-sm font-black text-white"
          >
            Continue as guest
          </a>
        </div>
      </div>
    );
  }

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    if (!email.trim() || password.length < (mode === "signup" ? 8 : 6)) {
      setError(`Enter a valid email and password (${mode === "signup" ? "8+" : "6+"} characters).`);
      return;
    }
    setBusy(true);
    try {
      if (mode === "signin") {
        const user = await client.signInWithPassword(email.trim(), password);
        await finishAuth(user.email ?? email.trim(), user.id);
      } else {
        await client.signUpWithPassword(email.trim(), password, displayName || undefined);
        setMessage("Account created. Check your inbox if email confirmation is enabled.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleSendOtp = async () => {
    setError(null);
    setMessage(null);
    if (!email.trim()) {
      setError("Enter your email address first.");
      return;
    }
    setBusy(true);
    try {
      await client.sendEmailOtp(email.trim());
      setOtpSent(true);
      setMessage("We sent a 6-digit code and sign-in link to your email.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send code.");
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    if (!email.trim() || otpCode.trim().length < 6) {
      setError("Enter the 6-digit code from your email.");
      return;
    }
    setBusy(true);
    try {
      const user = await client.verifyEmailOtpCode(email.trim(), otpCode.trim(), "email");
      await finishAuth(user.email ?? email.trim(), user.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid or expired code.");
    } finally {
      setBusy(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    if (!email.trim()) {
      setError("Enter your email address.");
      return;
    }
    setBusy(true);
    try {
      await client.requestPasswordReset(email.trim());
      setMessage("If that address is registered, a password reset link is on the way.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send reset email.");
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    if (password.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      await client.updatePassword(password);
      setMessage("Password updated! Redirecting...");
      if (typeof window !== "undefined") window.location.href = redirectAfterAuth;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update password.");
    } finally {
      setBusy(false);
    }
  };

  const strength = passwordStrength(password);

  return (
    <div className="rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface)] p-6 shadow-sm">
      <div className="flex items-center gap-2.5">
        {logo}
        <div>
          <h1 className="font-display text-2xl font-black text-[var(--ink)]">
            {mode === "signup"
              ? `Create your ${appName} account`
              : mode === "otp"
                ? "Sign in with email code"
                : mode === "forgot"
                  ? "Reset your password"
                  : mode === "reset"
                    ? "Choose a new password"
                    : `Sign in to ${appName}`}
          </h1>
          <p className="text-xs font-semibold text-[var(--ink-muted)]">{subtitle}</p>
        </div>
      </div>

      {(mode === "signin" || mode === "signup") && (
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button
            type="button"
            className="min-h-11 rounded-[var(--radius-sm)] border-2 border-[var(--line)] bg-[var(--surface)] px-3 text-xs font-black text-[var(--ink)] hover:border-[var(--brand)]"
            onClick={() => void client.signInWithOAuth("apple", redirectAfterAuth).catch((e) => setError(String(e)))}
          >
            Continue with Apple
          </button>
          <button
            type="button"
            className="min-h-11 rounded-[var(--radius-sm)] border-2 border-[var(--line)] bg-[var(--surface)] px-3 text-xs font-black text-[var(--ink)] hover:border-[var(--brand)]"
            onClick={() => void client.signInWithOAuth("google", redirectAfterAuth).catch((e) => setError(String(e)))}
          >
            Continue with Google
          </button>
        </div>
      )}

      {(mode === "signin" || mode === "signup") && (
        <form onSubmit={(e) => void handlePasswordSubmit(e)} className="mt-4 space-y-3 border-t border-[var(--line)] pt-4">
          {mode === "signup" && (
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Display name"
              autoComplete="name"
              maxLength={50}
              className="w-full rounded-[var(--radius-sm)] border-2 border-[var(--line)] bg-[var(--surface)] px-3.5 py-2.5 text-sm font-bold text-[var(--ink)] focus:border-[var(--brand)] focus:outline-none"
            />
          )}
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
            className="w-full rounded-[var(--radius-sm)] border-2 border-[var(--line)] bg-[var(--surface)] px-3.5 py-2.5 text-sm font-bold text-[var(--ink)] focus:border-[var(--brand)] focus:outline-none"
          />
          <div>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === "signup" ? "Password (8+ characters)" : "Password"}
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              className="w-full rounded-[var(--radius-sm)] border-2 border-[var(--line)] bg-[var(--surface)] px-3.5 py-2.5 text-sm font-bold text-[var(--ink)] focus:border-[var(--brand)] focus:outline-none"
            />
            {mode === "signup" && password.length > 0 && (
              <p className="mt-1 text-[11px] font-bold text-[var(--ink-muted)]">Strength: {strength}</p>
            )}
          </div>
          <button
            type="submit"
            disabled={busy}
            className="min-h-11 w-full rounded-[var(--radius-sm)] bg-[var(--brand-strong)] px-4 py-2 text-sm font-black text-white disabled:opacity-60"
          >
            {busy ? "Working..." : mode === "signin" ? "Sign in" : "Create account"}
          </button>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
            <button type="button" onClick={() => { setMode("otp"); setError(null); setMessage(null); }} className="text-[var(--brand-strong)] hover:underline">
              Use 6-digit email code
            </button>
            <button type="button" onClick={() => { setMode("forgot"); setError(null); setMessage(null); }} className="text-[var(--ink-muted)] hover:underline">
              Forgot password?
            </button>
          </div>
          <button
            type="button"
            onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setError(null); setMessage(null); }}
            className="text-xs font-bold text-[var(--brand-strong)] hover:underline"
          >
            {mode === "signin" ? "Need an account? Create one" : "Already have an account? Sign in"}
          </button>
        </form>
      )}

      {mode === "otp" && (
        <form onSubmit={(e) => void handleVerifyOtp(e)} className="mt-5 space-y-3">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
            className="w-full rounded-[var(--radius-sm)] border-2 border-[var(--line)] bg-[var(--surface)] px-3.5 py-2.5 text-sm font-bold text-[var(--ink)] focus:border-[var(--brand)] focus:outline-none"
          />
          {!otpSent ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSendOtp()}
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-[var(--brand-strong)] px-4 py-2 text-sm font-black text-white disabled:opacity-60"
            >
              <Mail size={16} /> Send 6-digit code
            </button>
          ) : (
            <>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={8}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
                placeholder="123456"
                className="w-full rounded-[var(--radius-sm)] border-2 border-[var(--line)] bg-[var(--surface)] px-3.5 py-3 text-center text-xl font-black tracking-[0.35em] text-[var(--ink)] focus:border-[var(--brand)] focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy}
                className="min-h-11 w-full rounded-[var(--radius-sm)] bg-[var(--brand-strong)] px-4 py-2 text-sm font-black text-white disabled:opacity-60"
              >
                {busy ? "Verifying..." : "Verify & sign in"}
              </button>
              <button type="button" onClick={() => void handleSendOtp()} className="text-xs font-bold text-[var(--brand-strong)] hover:underline">
                Resend code
              </button>
            </>
          )}
          <button type="button" onClick={() => { setMode("signin"); setOtpSent(false); setError(null); setMessage(null); }} className="block text-xs font-bold text-[var(--ink-muted)] hover:underline">
            Back to password sign-in
          </button>
        </form>
      )}

      {mode === "forgot" && (
        <form onSubmit={(e) => void handleForgot(e)} className="mt-5 space-y-3">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
            className="w-full rounded-[var(--radius-sm)] border-2 border-[var(--line)] bg-[var(--surface)] px-3.5 py-2.5 text-sm font-bold text-[var(--ink)] focus:border-[var(--brand)] focus:outline-none"
          />
          <button
            type="submit"
            disabled={busy}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-[var(--brand-strong)] px-4 py-2 text-sm font-black text-white disabled:opacity-60"
          >
            <KeyRound size={16} /> Send reset link
          </button>
          <button type="button" onClick={() => { setMode("signin"); setError(null); setMessage(null); }} className="block text-xs font-bold text-[var(--ink-muted)] hover:underline">
            Back to sign-in
          </button>
        </form>
      )}

      {mode === "reset" && (
        <form onSubmit={(e) => void handleReset(e)} className="mt-5 space-y-3">
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="New password (8+ characters)"
            autoComplete="new-password"
            className="w-full rounded-[var(--radius-sm)] border-2 border-[var(--line)] bg-[var(--surface)] px-3.5 py-2.5 text-sm font-bold text-[var(--ink)] focus:border-[var(--brand)] focus:outline-none"
          />
          <input
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Confirm new password"
            autoComplete="new-password"
            className="w-full rounded-[var(--radius-sm)] border-2 border-[var(--line)] bg-[var(--surface)] px-3.5 py-2.5 text-sm font-bold text-[var(--ink)] focus:border-[var(--brand)] focus:outline-none"
          />
          <button
            type="submit"
            disabled={busy}
            className="min-h-11 w-full rounded-[var(--radius-sm)] bg-[var(--brand-strong)] px-4 py-2 text-sm font-black text-white disabled:opacity-60"
          >
            Save new password
          </button>
        </form>
      )}

      {message ? (
        <p className="mt-3 flex items-center gap-1.5 text-xs font-bold text-emerald-700">
          <CheckCircle2 size={14} /> {message}
        </p>
      ) : null}
      {error ? <p className="mt-3 text-xs font-bold text-rose-600">{error}</p> : null}

      <p className="mt-5 flex items-center gap-1.5 text-[11px] font-semibold text-[var(--ink-faint)]">
        <ShieldCheck size={14} /> Protected by rate-limiting and RLS. Your data is never sold.
      </p>
    </div>
  );
}

export interface SaasAccountSecurityCardProps<TState extends { updatedAt?: number }> {
  client: SaasBrowserClient<TState>;
  email?: string;
  planLabel?: string;
  billingWarning?: boolean;
  manageBillingHref?: string;
  onSignedOut?: () => void;
  onExportData?: () => void;
  onDeleteAccount?: () => Promise<void> | void;
}

/**
 * Drop-in account security controls: active plan badge, dunning warning,
 * password change, sign-out this device vs all devices, export & GDPR delete.
 */
export function SaasAccountSecurityCard<TState extends { updatedAt?: number }>({
  client,
  email,
  planLabel = "Free",
  billingWarning = false,
  manageBillingHref = "/pricing",
  onSignedOut,
  onExportData,
  onDeleteAccount,
}: SaasAccountSecurityCardProps<TState>) {
  const [pwOpen, setPwOpen] = useState(false);
  const [newPw, setNewPw] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setNotice(null);
    setBusy(true);
    try {
      await client.updatePassword(newPw);
      setNewPw("");
      setPwOpen(false);
      setNotice("Password updated.");
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Could not update password.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-2)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-bold text-[var(--ink-muted)]">
          {email ? `Signed in as ${email}` : "Guest session (local only)"}
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-[var(--brand-strong)] px-2.5 py-0.5 text-[11px] font-black text-[var(--brand-strong)]">
            {planLabel}
          </span>
          <a href={manageBillingHref} className="text-[11px] font-black text-[var(--brand-strong)] hover:underline">
            Manage plan
          </a>
        </div>
      </div>

      {billingWarning ? (
        <div className="flex items-center gap-2 rounded-[var(--radius-sm)] border border-amber-400 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900">
          <AlertTriangle size={14} /> Payment needs attention. Update your card before your grace period ends.
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {email ? (
          <>
            <button
              type="button"
              onClick={() => setPwOpen((v) => !v)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-xs font-bold text-[var(--ink)]"
            >
              <KeyRound size={13} /> Change password
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                await client.signOut("local");
                setBusy(false);
                onSignedOut?.();
              }}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-xs font-bold text-[var(--ink)]"
            >
              <LogOut size={13} /> Sign out this device
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                await client.signOut("global");
                setBusy(false);
                onSignedOut?.();
              }}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-xs font-bold text-[var(--ink)]"
            >
              <ShieldCheck size={13} /> Sign out all devices
            </button>
          </>
        ) : null}
        {onExportData ? (
          <button
            type="button"
            onClick={onExportData}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-xs font-bold text-[var(--ink)]"
          >
            Export JSON
          </button>
        ) : null}
        {onDeleteAccount ? (
          !confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-xs font-bold text-rose-600"
            >
              <Trash2 size={13} /> Delete account
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  await onDeleteAccount();
                  setBusy(false);
                }}
                className="min-h-9 rounded-[var(--radius-sm)] bg-rose-600 px-3 py-1.5 text-xs font-black text-white"
              >
                Confirm delete &amp; cancel billing
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="min-h-9 rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-xs font-bold"
              >
                Cancel
              </button>
            </div>
          )
        ) : null}
      </div>

      {pwOpen ? (
        <form onSubmit={(e) => void changePassword(e)} className="flex flex-wrap gap-2 pt-2">
          <input
            type="password"
            value={newPw}
            onChange={(e) => setNewPw(e.target.value)}
            placeholder="New password (8+ chars)"
            className="flex-1 rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-xs font-bold"
          />
          <button type="submit" disabled={busy} className="rounded-[var(--radius-sm)] bg-[var(--brand-strong)] px-3 py-1.5 text-xs font-black text-white">
            Save
          </button>
        </form>
      ) : null}

      {notice ? <p className="text-xs font-bold text-emerald-700">{notice}</p> : null}
      {err ? <p className="text-xs font-bold text-rose-600">{err}</p> : null}
    </div>
  );
}

export interface SaasPublicAccountDeletionCardProps<TState extends { updatedAt?: number }> {
  client: SaasBrowserClient<TState>;
  appName: string;
  supportEmail?: string;
}

/**
 * Standalone public web deletion flow required by Google Play Data Safety
 * and Apple App Store Guideline 5.1.1(v).
 */
export function SaasPublicAccountDeletionCard<TState extends { updatedAt?: number }>({
  client,
  appName,
  supportEmail,
}: SaasPublicAccountDeletionCardProps<TState>) {
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const runDelete = async () => {
    setBusy(true);
    setErr(null);
    try {
      await client.deleteAccount();
      setDone(true);
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Could not delete account.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface)] p-6 shadow-sm">
      <h1 className="font-display text-2xl font-black text-[var(--ink)]">Delete your {appName} account</h1>
      <p className="mt-2 text-sm font-semibold text-[var(--ink-muted)]">
        This permanently deletes your profile, cloud progress, and cancels any active subscription to prevent future charges.
      </p>
      {done ? (
        <p className="mt-4 flex items-center gap-2 rounded-[var(--radius-sm)] bg-emerald-50 p-3 text-sm font-bold text-emerald-800">
          <CheckCircle2 size={16} /> Your account and associated data have been scheduled for permanent deletion.
        </p>
      ) : (
        <div className="mt-5 space-y-3">
          <label className="flex items-start gap-2 text-xs font-bold text-[var(--ink-muted)]">
            <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-0.5" />
            I understand this action is permanent and cannot be undone.
          </label>
          <button
            type="button"
            disabled={!confirmed || busy}
            onClick={() => void runDelete()}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-rose-600 px-4 py-2 text-sm font-black text-white disabled:opacity-50"
          >
            <Trash2 size={16} /> {busy ? "Deleting..." : "Permanently delete account & data"}
          </button>
          {err ? <p className="text-xs font-bold text-rose-600">{err}</p> : null}
        </div>
      )}
      {supportEmail ? (
        <p className="mt-4 text-xs font-semibold text-[var(--ink-faint)]">
          Already uninstalled the app or need manual deletion? Email {supportEmail}.
        </p>
      ) : null}
    </div>
  );
}
