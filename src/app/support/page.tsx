"use client";

import Link from "next/link";
import { LifeBuoy, ShieldAlert, Terminal } from "lucide-react";
import { ErpShell } from "@/components/ErpShell";
import { useTrade } from "@/components/TradeProvider";
import { useEffect, useState } from "react";

interface OutboxItem {
  id: string;
  template: string;
  recipient: string;
  subject: string;
  status: string;
  createdAtUtc: string;
}

export default function SupportPage() {
  const { callApi, loading } = useTrade();
  const [healthNote, setHealthNote] = useState<string | null>(null);
  const [outbox, setOutbox] = useState<OutboxItem[]>([]);
  const [persistenceMode, setPersistenceMode] = useState<string>("MOCK_MODE");

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch("/api/v1/outbox");
        const json = (await res.json()) as { ok?: boolean; persistenceMode?: string; emails?: OutboxItem[] };
        if (json.ok) {
          setPersistenceMode(json.persistenceMode ?? "MOCK_MODE");
          setOutbox(json.emails ?? []);
        }
      } catch {
        // leave empty on error
      }
    })();
  }, []);

  const checkHealth = async () => {
    const res = await callApi("Check system observability", "/api/v1/observability");
    if (res.ok) {
      setHealthNote("API observability endpoint responded HTTP 200 OK.");
    } else {
      setHealthNote(`Health check returned HTTP ${res.httpStatus}.`);
    }
  };

  return (
    <ErpShell breadcrumb="Support & SLA" showReceipt={false}>
      <section className="card shadow-sm mb-3 st-band-compact" aria-label="Support header">
        <div className="row g-3 align-items-center">
          <div className="col-lg-8">
            <h1 className="mb-1">Support &amp; Incident Operations</h1>
            <p className="text-body-secondary mb-0">
              Troubleshooting guides, error code lookup, and reference SLA response targets.
            </p>
          </div>
          <div className="col-lg-4 d-flex flex-wrap gap-2 justify-content-lg-end">
            <button type="button" className="btn btn-primary" disabled={loading} onClick={checkHealth}>
              Run Health Check
            </button>
            <a href="https://github.com/SaadLamkadam/sportstrade-os/issues" className="btn btn-outline-secondary">
              Open GitHub Issue
            </a>
          </div>
        </div>
      </section>

      {healthNote && (
        <div className="alert alert-success mb-3" role="status">
          {healthNote}
        </div>
      )}

      <div className="row g-3 mb-3">
        <div className="col-lg-7">
          <div className="card shadow-sm st-band-workspace h-100">
            <h2 className="h5 mb-2 d-flex align-items-center gap-2">
              <LifeBuoy size={18} aria-hidden="true" />
              <span>Reference Incident Severity Matrix</span>
            </h2>
            <p className="small text-body-secondary mb-3">
              These targets describe the operational runbook model for a production deployment.
            </p>
            <div className="table-responsive border rounded" tabIndex={0}>
              <table className="table table-hover align-middle mb-0">
                <caption className="visually-hidden">Incident severity and target response times</caption>
                <thead>
                  <tr>
                    <th scope="col">Severity</th>
                    <th scope="col">Example Event</th>
                    <th scope="col">Target Ack</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><span className="st-status st-tone-amber">P0 Critical</span></td>
                    <td>Checkout blocked, auth bypass, inventory drift</td>
                    <td className="num">15 min</td>
                  </tr>
                  <tr>
                    <td><span className="st-status st-tone-amber">P1 High</span></td>
                    <td>Customs release or invoice PDF generation failing</td>
                    <td className="num">1 hour</td>
                  </tr>
                  <tr>
                    <td><span className="st-status st-tone-cobalt">P2 Medium</span></td>
                    <td>CSV import validation edge case or slow filter</td>
                    <td className="num">1 business day</td>
                  </tr>
                  <tr>
                    <td><span className="st-status st-tone-teal">P3 Low</span></td>
                    <td>Copy updates, report column requests</td>
                    <td className="num">3 business days</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="col-lg-5">
          <div className="card shadow-sm st-band-workspace h-100">
            <h2 className="h5 mb-2 d-flex align-items-center gap-2">
              <ShieldAlert size={18} aria-hidden="true" />
              <span>Common RFC 7807 Codes</span>
            </h2>
            <ul className="list-unstyled small mb-3">
              <li className="mb-2"><code>ST-1001</code>: Quantity must be a positive whole integer.</li>
              <li className="mb-2"><code>ST-1002</code>: Requested quantity exceeds available stock.</li>
              <li className="mb-2"><code>ST-1013</code>: Active role is not authorized for this action.</li>
              <li className="mb-2"><code>ST-2001</code>: Container customs documents incomplete.</li>
              <li className="mb-2"><code>ST-4008</code>: Duplicate SKU-size-color variant rejected.</li>
            </ul>
            <Link href="/usability-lab" className="btn btn-outline-secondary btn-sm d-inline-flex align-items-center gap-2">
              <Terminal size={14} aria-hidden="true" />
              <span>Open Verification Lab</span>
            </Link>
          </div>
        </div>
      </div>

      <section className="card shadow-sm st-band-workspace" aria-label="Transactional email outbox">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
          <h2 className="h5 mb-0">Transactional Email Outbox (Sandbox / Queued)</h2>
          <span className="st-status st-tone-cobalt">{persistenceMode}</span>
        </div>
        <p className="small text-body-secondary mb-3">
          When <code>RESEND_API_KEY</code> is not configured, order confirmations and shipping notices stay visibly queued here instead of silently dropping.
        </p>
        {outbox.length === 0 ? (
          <p className="small text-body-secondary mb-0">
            No queued emails yet. Place a checkout via <code>POST /api/v1/checkout</code> to inspect outbox rows.
          </p>
        ) : (
          <div className="table-responsive border rounded" tabIndex={0}>
            <table className="table table-hover align-middle mb-0">
              <caption className="visually-hidden">Queued transactional email outbox</caption>
              <thead>
                <tr>
                  <th scope="col">Template</th>
                  <th scope="col">Recipient</th>
                  <th scope="col">Subject</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {outbox.map((row) => (
                  <tr key={row.id}>
                    <td><code>{row.template}</code></td>
                    <td>{row.recipient}</td>
                    <td>{row.subject}</td>
                    <td><span className="st-status st-tone-amber">{row.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </ErpShell>
  );
}
