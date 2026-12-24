"use client";

import { SaasAccountSecurityCard } from "@saas/backbone/ui";
import { sportstradeClient } from "@/lib/saas-client";
import { ErpShell } from "@/components/ErpShell";

export default function AccountPage() {
  return (
    <ErpShell breadcrumb="Account & Security" showReceipt={false}>
      <section className="card shadow-sm mb-3 st-band-compact" aria-label="Account header">
        <h1 className="mb-1">Account &amp; Security</h1>
        <p className="text-body-secondary mb-0">
          Manage your session, security settings, and data export options.
        </p>
      </section>
      <div className="card shadow-sm st-band-workspace" style={{ maxWidth: "44rem" }}>
        <SaasAccountSecurityCard client={sportstradeClient} />
      </div>
    </ErpShell>
  );
}
