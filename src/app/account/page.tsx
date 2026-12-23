"use client";

import { SaasAccountSecurityCard } from "@saas/backbone/ui";
import { sportstradeClient } from "@/lib/saas-client";
import Link from "next/link";

export default function AccountPage() {
  return (
    <main id="main" className="shell" style={{ paddingTop: "3rem", paddingBottom: "4rem" }}>
      <div style={{ maxWidth: "42rem", margin: "0 auto" }}>
        <p style={{ marginBottom: "1rem" }}>
          <Link href="/" className="btn">
            Back to SportsTrade OS Console
          </Link>
        </p>
        <h1 style={{ fontSize: "2rem", marginBottom: "0.5rem" }}>Account &amp; Security</h1>
        <p style={{ marginBottom: "1.5rem" }}>
          Manage sessions, subscription entitlement, password security, and GDPR zombie-safe deletion.
        </p>
        <SaasAccountSecurityCard client={sportstradeClient} />
      </div>
    </main>
  );
}
