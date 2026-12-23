"use client";

import { SaasAccountSecurityCard } from "@saas/backbone/ui";
import { sportstradeClient } from "@/lib/saas-client";
import { ErpShell } from "@/components/ErpShell";

export default function AccountPage() {
  return (
    <ErpShell breadcrumb="Account / Security & Entitlements" showReceipt={false}>
      <div className="bs-panel panel-primary" style={{ maxWidth: "42rem" }}>
        <div className="bs-panel-heading">
          <span>Account &amp; Security</span>
          <span className="bs-label label-success">GDPR SAFE</span>
        </div>
        <div className="bs-panel-body">
          <SaasAccountSecurityCard client={sportstradeClient} />
        </div>
      </div>
    </ErpShell>
  );
}
