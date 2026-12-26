"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Plug, ShieldCheck } from "lucide-react";
import { ErpShell } from "@/components/ErpShell";
import { useTrade } from "@/components/TradeProvider";
import { PageHeaderCard } from "@/components/FormControls";

const SAMPLE_CSV = `sku,title,category,size,color,warehouseBin,locationId,onHand,msrpExVatEur,unitLandedCostEur
CSV-SHOE-10,Harbor Tempo CSV,Footwear,EU 42,Navy,HF-A09,LOC-HAL-FAR,18,139.00,54.00
CSV-BAD-ROW,Invalid Fractional Row,Footwear,EU 42,Blue,HF-A09,LOC-HAL-FAR,2.5,129.00,50.00`;

const IN_PROCESS_ADAPTERS = [
  { name: "ANSI X12 EDI (850 / 856 / 810)", pkg: "node-x12", status: "ACTIVE", note: "Generates and parses PO, ASN, and invoice EDI envelopes in-process." },
  { name: "GS1-128 / EAN-13 / QR Barcodes", pkg: "bwip-js", status: "ACTIVE", note: "Deterministic SVG barcode rendering verified in invariant probes." },
  { name: "PDF VAT Invoices, POs & Credit Notes", pkg: "jspdf + jspdf-autotable", status: "ACTIVE", note: "Generates real %PDF- documents in memory with line-item totals." },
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
  const { loading, callApi } = useTrade();
  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [csvReport, setCsvReport] = useState<{ validRows?: unknown[]; errors?: Array<{ row: number; message: string }>; committedCount?: number } | null>(null);
  const [ediOutput, setEdiOutput] = useState<{ docType: string; raw: string; parsed: { transactionCode: string; segmentCount: number } } | null>(null);
  const [webhookOutput, setWebhookOutput] = useState<{ signature: string; validOk: boolean; tamperRejected: boolean } | null>(null);

  const runCsv = async (action: "csv_dry_run" | "csv_commit") => {
    const res = await callApi(action === "csv_dry_run" ? "Dry-run CSV import" : "Commit CSV rows", "/api/v1/integrations/test", {
      method: "POST",
      body: { action, csvText },
    });
    if (res.ok) {
      setCsvReport(res as typeof csvReport);
    }
  };

  const runEdi = async (docType: "850" | "856" | "810") => {
    const res = await callApi(`Generate EDI ${docType}`, "/api/v1/integrations/test", {
      method: "POST",
      body: { action: "edi", docType },
    });
    if (res.ok) {
      setEdiOutput(res as unknown as typeof ediOutput);
    }
  };

  const runWebhook = async () => {
    const res = await callApi("Test HMAC webhook", "/api/v1/integrations/test", {
      method: "POST",
      body: { action: "webhook", orderId: "OMN-2026-404" },
    });
    if (res.ok) {
      setWebhookOutput(res as unknown as typeof webhookOutput);
    }
  };

  return (
    <ErpShell breadcrumb="Integrations & EDI" showReceipt={false}>
      <PageHeaderCard
        title="Integrations and protocol workbench"
        description="Test live ANSI X12 EDI, HMAC-SHA256 webhooks, and bulk SKU CSV onboarding directly in this page."
        primaryAction={
          <Link href="/usability-lab" className="btn btn-primary">
            Run adapter probes
          </Link>
        }
        secondaryActions={
          <a href="/api/v1/openapi.json" className="btn btn-outline-secondary">
            OpenAPI JSON
          </a>
        }
      />

      {/* Interactive Workbench */}
      <section className="card shadow-sm mb-3" aria-label="Interactive workbench">
        <div className="card-header bg-body-tertiary pt-2 pb-0 px-3">
          <ul className="nav nav-tabs card-header-tabs" role="tablist">
            <li className="nav-item" role="presentation">
              <button className="nav-link active" id="csv-tab" data-bs-toggle="tab" data-bs-target="#csv-pane" type="button" role="tab" aria-controls="csv-pane" aria-selected="true">
                Bulk CSV wizard
              </button>
            </li>
            <li className="nav-item" role="presentation">
              <button className="nav-link" id="edi-tab" data-bs-toggle="tab" data-bs-target="#edi-pane" type="button" role="tab" aria-controls="edi-pane" aria-selected="false">
                ANSI X12 EDI tester
              </button>
            </li>
            <li className="nav-item" role="presentation">
              <button className="nav-link" id="wh-tab" data-bs-toggle="tab" data-bs-target="#wh-pane" type="button" role="tab" aria-controls="wh-pane" aria-selected="false">
                HMAC webhook tester
              </button>
            </li>
          </ul>
        </div>
        <div className="card-body st-band-workspace tab-content">
          <div className="tab-pane fade show active" id="csv-pane" role="tabpanel" aria-labelledby="csv-tab" tabIndex={0}>
            <label htmlFor="csv-paste" className="form-label small fw-semibold mb-1">
              Paste CSV rows (validates integer quantities before committing)
            </label>
            <textarea
              id="csv-paste"
              rows={4}
              className="form-control num small mb-3"
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
            />
            <div className="d-flex flex-wrap gap-2 mb-3">
              <button type="button" className="btn btn-primary" disabled={loading} onClick={() => runCsv("csv_dry_run")}>
                Run dry-run check
              </button>
              <button type="button" className="btn btn-outline-secondary" disabled={loading} onClick={() => runCsv("csv_commit")}>
                Commit valid rows to inventory
              </button>
            </div>
            {csvReport && (
              <div className="alert alert-info small mb-0" role="status">
                <strong>Result:</strong>{" "}
                {csvReport.committedCount !== undefined
                  ? `Committed ${csvReport.committedCount} valid row(s) to inventory ledger.`
                  : `Accepted ${csvReport.validRows?.length ?? 0} valid row(s), rejected ${csvReport.errors?.length ?? 0} invalid row(s).`}
                {(csvReport.errors ?? []).map((e) => (
                  <div key={e.row} className="mt-1">
                    Row {e.row}: {e.message}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="tab-pane fade" id="edi-pane" role="tabpanel" aria-labelledby="edi-tab" tabIndex={0}>
            <div className="d-flex flex-wrap gap-2 mb-3">
              <button type="button" className="btn btn-outline-secondary" disabled={loading} onClick={() => runEdi("850")}>
                Generate X12 850 (PO)
              </button>
              <button type="button" className="btn btn-outline-secondary" disabled={loading} onClick={() => runEdi("856")}>
                Generate X12 856 (ASN)
              </button>
              <button type="button" className="btn btn-outline-secondary" disabled={loading} onClick={() => runEdi("810")}>
                Generate X12 810 (Invoice)
              </button>
            </div>
            {ediOutput && (
              <div>
                <div className="small mb-2">
                  Parsed transaction <strong>ST*{ediOutput.parsed.transactionCode}</strong> ({ediOutput.parsed.segmentCount} segments).
                </div>
                <pre className="st-receipt num" tabIndex={0}>{ediOutput.raw}</pre>
              </div>
            )}
          </div>

          <div className="tab-pane fade" id="wh-pane" role="tabpanel" aria-labelledby="wh-tab" tabIndex={0}>
            <button type="button" className="btn btn-primary mb-3" disabled={loading} onClick={runWebhook}>
              Sign and verify webhook payload
            </button>
            {webhookOutput && (
              <div className="alert alert-success small mb-0" role="status">
                <div>Valid signature accepted: <strong>{webhookOutput.validOk ? "PASS" : "FAIL"}</strong></div>
                <div>1-byte tampered payload rejected: <strong>{webhookOutput.tamperRejected ? "PASS" : "FAIL"}</strong></div>
                <div className="num mt-1">HMAC-SHA256: {webhookOutput.signature.slice(0, 32)}...</div>
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="card shadow-sm st-band-workspace mb-3" aria-label="Active software adapters">
        <h2 className="h5 mb-2 d-flex align-items-center gap-2">
          <CheckCircle2 size={18} className="text-success" aria-hidden="true" />
          <span>Active in-process software adapters</span>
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
          <span>External cloud and carrier connectors</span>
        </h2>
        <p className="small text-body-secondary mb-3 d-flex align-items-center gap-2">
          <ShieldCheck size={16} aria-hidden="true" />
          <span>Zero secrets committed. Supply these env vars to exit sandbox mode.</span>
        </p>
        <div className="table-responsive border rounded" tabIndex={0}>
          <table className="table table-hover align-middle mb-0">
            <caption className="visually-hidden">External cloud connectors and required env vars</caption>
            <thead>
              <tr>
                <th scope="col">Connector</th>
                <th scope="col">Required env var</th>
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
