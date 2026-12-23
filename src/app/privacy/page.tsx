"use client";

import { ErpShell } from "@/components/ErpShell";

export default function PrivacyPage() {
  return (
    <ErpShell breadcrumb="Governance / Privacy & Cookie Policy" showReceipt={false}>
      <div className="bs-panel panel-info">
        <div className="bs-panel-heading">
          <span>Privacy &amp; Cookie Policy</span>
          <span className="bs-label label-info">ZERO TRACKERS</span>
        </div>
        <div className="bs-panel-body">
          <p>SportsTrade OS is a synthetic reference platform. It does not collect personal data, does not sell or share user profiles, and uses zero third-party tracking cookies in demo mode.</p>
          <p>Optional Supabase authentication stores strictly essential session cookies only when you explicitly sign in via <code>/login</code>.</p>
        </div>
      </div>
    </ErpShell>
  );
}
