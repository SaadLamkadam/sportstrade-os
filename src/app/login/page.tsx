"use client";

import { SaasAuthCard } from "@saas/backbone/ui";
import { sportstradeClient } from "@/lib/saas-client";
import { ErpShell } from "@/components/ErpShell";

export default function LoginPage() {
  return (
    <ErpShell breadcrumb="Authentication / Trade Desk Sign In" showReceipt={false}>
      <div className="bs-panel panel-primary" style={{ maxWidth: "34rem" }}>
        <div className="bs-panel-heading">
          <span>Trade Desk Sign In</span>
          <span className="bs-label label-info">@saas/backbone</span>
        </div>
        <div className="bs-panel-body">
          <p style={{ marginBottom: "1rem" }}>
            Password, OAuth, 6-digit OTP, reset flow, and offline guest demo powered by the certified SaaS Backbone engine.
          </p>
          <SaasAuthCard client={sportstradeClient} appName="SportsTrade OS" />
        </div>
      </div>
    </ErpShell>
  );
}
