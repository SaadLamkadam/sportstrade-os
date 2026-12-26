"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SaasAuthCard } from "@saas/backbone/ui";
import { sportstradeClient } from "@/lib/saas-client";
import { ErpShell } from "@/components/ErpShell";
import { useTrade, type Role } from "@/components/TradeProvider";
import { PageHeaderCard } from "@/components/FormControls";

const PERSONAS: Array<{ name: string; role: Role; desc: string }> = [
  { name: "Elena Borg", role: "admin", desc: "Full access, approvals, flags, undo, invoicing" },
  { name: "Mark Camilleri", role: "buyer", desc: "POs, containers, customs, landed cost, reorders" },
  { name: "Josef Vella", role: "warehouse", desc: "Inventory CRUD, scan pick/pack/ship, RMA grading" },
  { name: "Sliema Pro Sports", role: "retailer", desc: "Read catalog, quote, checkout, RMA request" },
];

export default function LoginPage() {
  const router = useRouter();
  const { setRole, refreshSession } = useTrade();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  const handleLocalLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setOkMsg(null);
    setBusy(true);
    try {
      const res = await fetch("/api/v1/auth/session", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "login", email, password }),
      });
      const json = (await res.json()) as { ok?: boolean; detail?: string };
      if (!res.ok || !json.ok) {
        setErr(json.detail ?? "Sign in failed. Check email and password.");
        return;
      }
      await refreshSession();
      setOkMsg("Signed in. Redirecting to workspace...");
      setTimeout(() => router.push("/"), 400);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ErpShell breadcrumb="Trade Desk Sign In" showReceipt={false}>
      <PageHeaderCard
        title="Trade desk sign in"
        description="Sign in with a registered workspace account, pick a demo persona, or connect Supabase Auth."
        primaryAction={
          <Link href="/signup" className="btn btn-primary">
            Create free account
          </Link>
        }
      />

      <div className="row g-3 mb-3">
        <div className="col-lg-5">
          <div className="card shadow-sm st-band-workspace h-100">
            <h2 className="h5 mb-3">Workspace email sign in</h2>
            {err && <div className="alert alert-danger py-2 small" role="alert">{err}</div>}
            {okMsg && <div className="alert alert-success py-2 small" role="status">{okMsg}</div>}
            <form onSubmit={handleLocalLogin} className="mb-4">
              <div className="mb-3">
                <label htmlFor="li-email" className="form-label small fw-semibold mb-1">Work email</label>
                <input id="li-email" type="email" required className="form-control" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="alex@example.com" />
              </div>
              <div className="mb-3">
                <label htmlFor="li-pass" className="form-label small fw-semibold mb-1">Password</label>
                <input id="li-pass" type="password" required className="form-control" value={password} onChange={(e) => setPassword(e.target.value)} />
              </div>
              <button type="submit" className="btn btn-primary w-100" disabled={busy}>
                {busy ? "Signing in..." : "Sign in"}
              </button>
            </form>

            <h3 className="h6 mb-2">Cloud SSO (optional Supabase)</h3>
            <SaasAuthCard client={sportstradeClient} appName="SportsTrade OS" />
          </div>
        </div>

        <div className="col-lg-7">
          <div className="card shadow-sm st-band-workspace h-100">
            <h2 className="h5 mb-2">Quick demo personas (RBAC matrix)</h2>
            <p className="small text-body-secondary mb-3">
              Server routes enforce permissions using HMAC-signed HTTP-only session cookies.
            </p>
            <div className="table-responsive border rounded" tabIndex={0}>
              <table className="table table-hover align-middle mb-0">
                <caption className="visually-hidden">Demo personas and RBAC permissions</caption>
                <thead>
                  <tr>
                    <th scope="col">Demo identity</th>
                    <th scope="col">Role</th>
                    <th scope="col">Allowed operations</th>
                    <th scope="col" className="text-end">Switch</th>
                  </tr>
                </thead>
                <tbody>
                  {PERSONAS.map((p) => (
                    <tr key={p.role}>
                      <td className="fw-semibold">{p.name}</td>
                      <td className="num">{p.role}</td>
                      <td className="small">{p.desc}</td>
                      <td className="text-end">
                        <button
                          type="button"
                          className="btn btn-outline-secondary btn-sm-table"
                          onClick={() => {
                            setRole(p.role);
                            router.push("/");
                          }}
                        >
                          Use {p.role}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </ErpShell>
  );
}
