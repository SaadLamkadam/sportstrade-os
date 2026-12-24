"use client";

import Link from "next/link";
import { ErpShell } from "@/components/ErpShell";

export default function TermsPage() {
  return (
    <ErpShell breadcrumb="Terms of Use" showReceipt={false}>
      <section className="card shadow-sm mb-3 st-band-compact" aria-label="Terms header">
        <h1 className="mb-1">Terms of Use &amp; Sandbox Notice</h1>
        <p className="text-body-secondary mb-0">
          Governing terms for using the SportsTrade OS demonstration workspace.
        </p>
      </section>

      <div className="card shadow-sm st-band-workspace" style={{ maxWidth: "52rem" }}>
        <h2 className="h5 mb-2">1. Synthetic Demonstration Data</h2>
        <p className="small">
          All organizations, EORI numbers, SKUs, containers, credit accounts, and invoice figures displayed
          in this app represent synthetic sample data for Valletta Athletic Imports Ltd. (a fictional Malta
          sports distributor). No real goods are shipped and no live payment cards are processed.
        </p>

        <h2 className="h5 mb-2">2. Acceptable Use &amp; Security</h2>
        <p className="small">
          Do not enter real personal data, payment card numbers, or production credentials into the demo
          environment. Role-based access controls and HMAC-signed session cookies are enforced server-side.
        </p>

        <h2 className="h5 mb-2">3. Warranty Disclaimer</h2>
        <p className="small">
          The software is provided as-is under the MIT License without warranty of merchantability or
          fitness for a particular purpose. Production deployment requires external database persistence,
          security review, and live carrier/payment integration credentials.
        </p>

        <h2 className="h5 mb-2">4. Related Policies</h2>
        <p className="small mb-0">
          Review our <Link href="/privacy">Privacy &amp; Cookie Policy</Link>,{" "}
          <Link href="/accessibility">Accessibility Statement</Link>, and{" "}
          <Link href="/support">Support &amp; Incident Operations</Link>.
        </p>
      </div>
    </ErpShell>
  );
}
