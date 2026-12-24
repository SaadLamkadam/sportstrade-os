"use client";

import Link from "next/link";
import { SaasAuthCard } from "@saas/backbone/ui";
import { sportstradeClient } from "@/lib/saas-client";
import { ErpShell } from "@/components/ErpShell";

export default function LoginPage() {
  return (
    <ErpShell breadcrumb="Trade Desk Sign In" showReceipt={false}>
      <section className="card shadow-sm mb-3 st-band-compact" aria-label="Sign in header">
        <div className="row g-3 align-items-center">
          <div className="col-lg-8">
            <h1 className="mb-1">Trade Desk Sign In</h1>
            <p className="text-body-secondary mb-0">
              Optional Supabase authentication, HMAC-signed local sessions, and RBAC demo role matrix.
            </p>
          </div>
          <div className="col-lg-4 text-lg-end">
            <Link href="/signup" className="btn btn-primary">
              Create Free Account
            </Link>
          </div>
        </div>
      </section>
      <div className="row g-3">
        <div className="col-lg-5">
          <div className="card shadow-sm st-band-workspace h-100">
            <h2 className="mb-2">Account Sign In</h2>
            <SaasAuthCard client={sportstradeClient} appName="SportsTrade OS" />
          </div>
        </div>
        <div className="col-lg-7">
          <div className="card shadow-sm st-band-workspace h-100">
            <h2 className="mb-2">Demo Role Permission Matrix</h2>
            <p className="small text-body-secondary mb-3">
              Server API routes enforce these permissions via <code>assertRolePermission</code>.
            </p>
            <div className="table-responsive border rounded" tabIndex={0}>
              <table className="table table-hover align-middle mb-0">
                <caption className="visually-hidden">Role permissions matrix</caption>
                <thead>
                  <tr>
                    <th scope="col">Demo Identity</th>
                    <th scope="col">Role</th>
                    <th scope="col">Allowed Operations</th>
                  </tr>
                </thead>
                <tbody>
                  <tr><td className="fw-semibold">Elena Borg</td><td className="num">admin</td><td>Full access, approvals, flags, undo, invoicing</td></tr>
                  <tr><td className="fw-semibold">Mark Camilleri</td><td className="num">buyer</td><td>POs, containers, customs, landed cost, reorders</td></tr>
                  <tr><td className="fw-semibold">Josef Vella</td><td className="num">warehouse</td><td>Inventory CRUD, scan pick/pack/ship, RMA grading</td></tr>
                  <tr><td className="fw-semibold">Sliema Pro Sports</td><td className="num">retailer</td><td>Read catalog, quote, checkout, request RMA (no stock writes)</td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </ErpShell>
  );
}
