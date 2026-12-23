"use client";

import { SaasAuthCard } from "@saas/backbone/ui";
import { sportstradeClient } from "@/lib/saas-client";
import Link from "next/link";

export default function LoginPage() {
  return (
    <main id="main" className="shell" style={{ paddingTop: "3rem", paddingBottom: "4rem" }}>
      <div style={{ maxWidth: "32rem", margin: "0 auto" }}>
        <p style={{ marginBottom: "1rem" }}>
          <Link href="/" className="btn">
            Back to SportsTrade OS Console
          </Link>
        </p>
        <h1 style={{ fontSize: "2rem", marginBottom: "0.5rem" }}>Trade Desk Sign In</h1>
        <p style={{ marginBottom: "1.5rem" }}>
          Powered by the portable <code>@saas/backbone</code> authentication module (Password, OAuth, 6-digit OTP, Reset, Offline Guest Demo).
        </p>
        <SaasAuthCard client={sportstradeClient} appName="SportsTrade OS" />
      </div>
    </main>
  );
}
