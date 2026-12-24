"use client";

import { ErpShell } from "@/components/ErpShell";

export default function PrivacyPage() {
  return (
    <ErpShell breadcrumb="Privacy & Cookie Policy" showReceipt={false}>
      <section className="card shadow-sm mb-3 st-band-compact" aria-label="Privacy header">
        <h1 className="mb-1">Privacy &amp; Cookie Policy</h1>
        <p className="text-body-secondary mb-0">
          SportsTrade OS runs on synthetic sample data with zero third-party advertising trackers.
        </p>
      </section>
      <div className="card shadow-sm st-band-workspace" style={{ maxWidth: "48rem" }}>
        <h2 className="mb-2">Data Handling in Demo Mode</h2>
        <p>
          All companies, EORI codes, containers, SKUs, and customer orders are synthetic. Demo mode does not
          collect personal data or sell user profiles.
        </p>
        <p className="mb-0">
          Session storage holds only your chosen demo viewing role and optional local usability telemetry
          counters. Optional Supabase authentication stores strictly essential session cookies only when
          you explicitly sign in at <code>/login</code>.
        </p>
      </div>
    </ErpShell>
  );
}
