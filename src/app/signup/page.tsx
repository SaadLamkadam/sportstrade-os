"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { UserPlus } from "lucide-react";
import { ErpShell } from "@/components/ErpShell";
import { useTrade, type Role } from "@/components/TradeProvider";

export default function SignupPage() {
  const router = useRouter();
  const { refreshSession } = useTrade();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [organization, setOrganization] = useState("");
  const [role, setRole] = useState<Role>("buyer");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/v1/auth/session", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "register",
          displayName,
          email,
          organization,
          role,
          password,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; detail?: string };
      if (!res.ok || !json.ok) {
        setError(json.detail ?? `Could not create account (HTTP ${res.status}).`);
        return;
      }
      await refreshSession();
      setSuccess(`Account created for ${email} with role "${role}". Redirecting to workspace...`);
      setTimeout(() => router.push("/"), 700);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ErpShell breadcrumb="Create Account" showReceipt={false}>
      <section className="card shadow-sm mb-3 st-band-compact" aria-label="Signup header">
        <h1 className="mb-1">Create Trade Desk Account</h1>
        <p className="text-body-secondary mb-0">
          Register a role-locked session signed with an HTTP-only HMAC-SHA256 cookie.
        </p>
      </section>

      <div className="row g-3">
        <div className="col-lg-6">
          <div className="card shadow-sm st-band-workspace">
            <h2 className="h5 mb-3 d-flex align-items-center gap-2">
              <UserPlus size={18} aria-hidden="true" />
              <span>Workspace Registration</span>
            </h2>

            {error && <div className="alert alert-danger py-2 small" role="alert">{error}</div>}
            {success && <div className="alert alert-success py-2 small" role="status">{success}</div>}

            <form onSubmit={onSubmit}>
              <div className="row g-3">
                <div className="col-md-6">
                  <label htmlFor="su-name" className="form-label small fw-semibold">Full Name</label>
                  <input id="su-name" className="form-control" required minLength={2} value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Alex Zammit" />
                </div>
                <div className="col-md-6">
                  <label htmlFor="su-org" className="form-label small fw-semibold">Organization / EORI</label>
                  <input id="su-org" className="form-control" required minLength={2} value={organization} onChange={(e) => setOrganization(e.target.value)} placeholder="Valletta Run Club Ltd." />
                </div>
                <div className="col-md-7">
                  <label htmlFor="su-email" className="form-label small fw-semibold">Work Email</label>
                  <input id="su-email" type="email" className="form-control" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="alex@example.com" />
                </div>
                <div className="col-md-5">
                  <label htmlFor="su-role" className="form-label small fw-semibold">Assigned Role</label>
                  <select id="su-role" className="form-select" value={role} onChange={(e) => setRole(e.target.value as Role)}>
                    <option value="retailer">Retail Partner (Read/Quote)</option>
                    <option value="buyer">Import Buyer (Ships/Costs)</option>
                    <option value="warehouse">Warehouse Staff (WMS/Stock)</option>
                    <option value="admin">Workspace Manager (Admin)</option>
                  </select>
                </div>
                <div className="col-md-6">
                  <label htmlFor="su-pass" className="form-label small fw-semibold">Password (min 8 chars)</label>
                  <input id="su-pass" type="password" className="form-control" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
                </div>
                <div className="col-md-6">
                  <label htmlFor="su-confirm" className="form-label small fw-semibold">Confirm Password</label>
                  <input id="su-confirm" type="password" className="form-control" required minLength={8} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
                </div>
              </div>
              <p className="small text-body-secondary mt-3 mb-3">
                By creating an account you acknowledge our <Link href="/terms">Terms of Use</Link> and <Link href="/privacy">Privacy Policy</Link>.
                Passwords are salted and hashed via <code>scrypt</code>.
              </p>
              <div className="d-flex flex-wrap gap-2">
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {busy ? "Creating..." : "Create Account"}
                </button>
                <Link href="/login" className="btn btn-outline-secondary">
                  Already have an account? Sign In
                </Link>
              </div>
            </form>
          </div>
        </div>

        <div className="col-lg-6">
          <div className="card shadow-sm st-band-workspace h-100">
            <h2 className="h5 mb-2">Role Enforcement Notice</h2>
            <p className="small text-body-secondary">
              Once registered and signed in, your session role is locked inside an HTTP-only HMAC-signed cookie.
              Sending a spoofed <code>x-trade-role: admin</code> header from a <code>retailer</code> session is
              ignored and rejected with HTTP 403 <code>ST-1013</code>.
            </p>
            <div className="alert alert-info small mb-0" role="note">
              This demo stores newly registered accounts in volatile server memory. Connect PostgreSQL / Supabase
              in production to persist accounts across restarts.
            </div>
          </div>
        </div>
      </div>
    </ErpShell>
  );
}
