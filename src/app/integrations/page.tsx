"use client";

import Link from "next/link";
import { CheckCircle2, Plug, ShieldCheck } from "lucide-react";
import { ErpShell } from "@/components/ErpShell";

const IN_PROCESS_ADAPTERS = [
  { name: "ANSI X12 EDI (850 / 856 / 810)", pkg: "node-x12", status: "ACTIVE", note: "Generates and parses PO, ASN, and invoice EDI envelopes in-process." },
  { name: "GS1-128 / EAN-13 / QR Barcodes", pkg: "bwip-js", status: "ACTIVE", note: "Deterministic SVG barcode rendering verified in invariant probes." },
  { name: "PDF VAT Invoices & POs", pkg: "jspdf + jspdf-autotable", status: "ACTIVE", note: "Generates real %PDF- documents in memory with line-item totals." },
  { name: "Bulk SKU CSV Import / Export", pkg: "papaparse + zod", status: "ACTIVE", note: "Validates integer stock quantities and rejects invalid rows." },
  { name: "Webhook HMAC-SHA256 Signing", pkg: "node:crypto", status: "ACTIVE", note: "Verifies webhook payload integrity and rejects tampered signatures." },
  { name: "7-Entity Global Fuzzy Search", pkg: "fuse.js", status: "ACTIVE", note: "Indexes SKUs, orders, customers, POs, containers, shops, and RMAs." },
];

const EXTERNAL_CONNECTORS = [
  { name: "PostgreSQL Persistence", envVar: "DATABASE_URL", status: "SANDBOX FALLBACK", note: "Prisma schema ready in prisma/schema.prisma; live DB not attached in demo." },
  { name: "Supabase Cloud Auth", envVar: "NEXT_PUBLIC_SUPABASE_URL", status: "SANDBOX FALLBACK", note: "Local HMAC cookie session active; configure Supabase keys for cloud SSO." },
  { name: "Stripe Payments & Webhooks", envVar: "STRIPE_WEBHOOK_SECRET", status: "NOT CONFIGURED", note: "No live charges performed in demo mode." },
  { name: "Malta Customs SAD / ASYCUDA", envVar: "MALTA_CUSTOMS_SAD_ENDPOINT", status: "NOT CONFIGURED", note: "Mocked document gate only; requires licensed customs broker credentials." },
  { name: "DHL / Carrier Shipping Labels", envVar: "DHL_CARRIER_API_KEY", status: "NOT CONFIGURED", note: "No external carrier labels purchased or dispatched." },
];

export default function IntegrationsPage() {
  return (
    <ErpShell breadcrumb="Integrations & EDI" showReceipt={false}>
      <section className="card shadow-sm mb-3 st-band-compact" aria-label="Integrations header">
        <div className="row g-3 align-items-center">
          <div className="col-lg-8">
            <h1 className="mb-1">Integrations &amp; Protocol Adapters</h1>
            <p className="text-body-secondary mb-0">
              Clear separation between active in-process software adapters and unconfigured external cloud rails.
            </p>
          </div>
          <div className="col-lg-4 d-flex flex-wrap gap-2 justify-content-lg-end">
            <Link href="/usability-lab" className="btn btn-primary">
              Run Adapter Probes
            </Link>
            <a href="/api/v1/openapi.json" className="btn btn-outline-secondary">
              OpenAPI JSON
            </a>
          </div>
        </div>
      </section>

      <section className="card shadow-sm st-band-workspace mb-3" aria-label="Active software adapters">
        <h2 className="h5 mb-2 d-flex align-items-center gap-2">
          <CheckCircle2 size={18} className="text-success" aria-hidden="true" />
          <span>Active In-Process Software Adapters</span>
        </h2>
        <div className="table-responsive border rounded" tabIndex={0}>
          <table className="table table-hover align-middle mb-0">
            <caption className="visually-hidden">Active in-process OSS adapters</caption>
            <thead>
              <tr>
                <th scope="col">Adapter</th>
                <th scope="col">Package</th>
                <th scope="col">Status</th>
                <th scope="col">Capability</th>
              </tr>
            </thead>
            <tbody>
              {IN_PROCESS_ADAPTERS.map((a) => (
                <tr key={a.name}>
                  <td className="fw-semibold">{a.name}</td>
                  <td className="num small">{a.pkg}</td>
                  <td><span className="st-status st-tone-teal">{a.status}</span></td>
                  <td className="small text-body-secondary">{a.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card shadow-sm st-band-workspace" aria-label="External connectors">
        <h2 className="h5 mb-2 d-flex align-items-center gap-2">
          <Plug size={18} aria-hidden="true" />
          <span>External Cloud &amp; Carrier Connectors</span>
        </h2>
        <p className="small text-body-secondary mb-3 d-flex align-items-center gap-2">
          <ShieldCheck size={16} aria-hidden="true" />
          <span>Zero secrets are committed. Supply these environment variables to exit sandbox mode.</span>
        </p>
        <div className="table-responsive border rounded" tabIndex={0}>
          <table className="table table-hover align-middle mb-0">
            <caption className="visually-hidden">External cloud connectors and required env vars</caption>
            <thead>
              <tr>
                <th scope="col">Connector</th>
                <th scope="col">Required Env Var</th>
                <th scope="col">Status</th>
                <th scope="col">Notes</th>
              </tr>
            </thead>
            <tbody>
              {EXTERNAL_CONNECTORS.map((c) => (
                <tr key={c.name}>
                  <td className="fw-semibold">{c.name}</td>
                  <td className="num small">{c.envVar}</td>
                  <td><span className="st-status st-tone-amber">{c.status}</span></td>
                  <td className="small text-body-secondary">{c.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </ErpShell>
  );
}
