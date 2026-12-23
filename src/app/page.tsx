"use client";

import Link from "next/link";
import { ShieldCheck, FileCode2 } from "lucide-react";
import { ErpShell } from "@/components/ErpShell";
import { useTrade } from "@/components/TradeProvider";

export default function HomePage() {
  const { snap, loading, callApi } = useTrade();

  return (
    <ErpShell breadcrumb="Valletta Athletic Imports Ltd [SYNTHETIC] / Overview">
      <div className="bs-alert-info" role="note">
        <strong>Synthetic Data &amp; Scope:</strong> All companies, EORI numbers (<code>MT99204100SYNTH</code>), containers, SKUs, and KPIs are strictly synthetic. Switch roles in the blue header bar to test live RBAC (<code>403 ST-1013</code>).
      </div>

      <div className="kpi-strip">
        <div className="kpi-tile kpi-tile-blue">
          <div className="kpi-tile-body">
            <div className="kpi-tile-val">{snap?.kpis.totalOnHand ?? 0}</div>
            <div className="kpi-tile-lbl">Hal Far On-Hand Units (ATP: {snap?.kpis.totalAvailable ?? 0})</div>
          </div>
          <Link href="/inventory" className="kpi-tile-foot">Open Size-Color Ledger &rarr;</Link>
        </div>

        <div className="kpi-tile kpi-tile-green">
          <div className="kpi-tile-body">
            <div className="kpi-tile-val">{snap?.kpis.auditChainValid ? "VERIFIED" : "CHECK"}</div>
            <div className="kpi-tile-lbl">SHA-256 Audit Chain ({snap?.kpis.auditChainLength ?? 0} events)</div>
          </div>
          <Link href="/governance" className="kpi-tile-foot">Open Audit &amp; Traces &rarr;</Link>
        </div>

        <div className="kpi-tile kpi-tile-amber">
          <div className="kpi-tile-body">
            <div className="kpi-tile-val">{snap?.kpis.activeContainers ?? 0} MTMAR</div>
            <div className="kpi-tile-lbl">Inbound Containers &amp; Customs</div>
          </div>
          <Link href="/imports" className="kpi-tile-foot">Open Customs Gate &rarr;</Link>
        </div>

        <div className="kpi-tile kpi-tile-red">
          <div className="kpi-tile-body">
            <div className="kpi-tile-val">{snap?.kpis.openCreditHolds ?? 0} HOLD</div>
            <div className="kpi-tile-lbl">B2B Credit ({snap?.kpis.pendingQuoteApprovals ?? 0} margin approvals)</div>
          </div>
          <Link href="/b2b" className="kpi-tile-foot">Open Credit Desk &rarr;</Link>
        </div>
      </div>

      <div className="bs-panel panel-primary">
        <div className="bs-panel-heading">
          <span>SPORTSTRADE OS EXECUTIVE COMMAND</span>
          <span className="mono" style={{ fontSize: "0.75rem" }}>DECIMAL(19,4) | UTC | IDEMPOTENT</span>
        </div>
        <div className="bs-panel-body">
          <h1>Import, B2B, B2C &amp; WMS control in one audited ledger.</h1>
          <p>
            Multi-page Malta-EU sports trade platform featuring HS TARIC landed cost math, customs checklist gating, B2B credit exposure, price waterfall guardrails, event-sourced stock, Hal Far serpentine WMS waves, and B2C fraud scoring.
          </p>
          <div className="actions">
            <button
              type="button"
              className="btn btn-bs-primary"
              disabled={loading}
              onClick={() => callApi("Verify SHA-256 audit chain", "/api/v1/audit/verify")}
            >
              <ShieldCheck size={16} aria-hidden="true" />
              Get Started: Verify Audit Chain
            </button>
            <a href="/api/v1/openapi.json" className="btn btn-bs-info">
              <FileCode2 size={16} aria-hidden="true" />
              OpenAPI 3.1 Spec
            </a>
            <Link href="/case-studies" className="btn btn-bs-success">
              Case Studies &amp; 90s Video
            </Link>
            <a href="https://github.com/SaadLamkadam/sportstrade-os" className="btn">
              GitHub Repo
            </a>
          </div>
        </div>
      </div>

      <div className="two-col">
        <div className="bs-panel panel-warning">
          <div className="bs-panel-heading">
            <span>Active Operational Alerts &amp; Holds</span>
            <span className="bs-label label-warning">ACTION NEEDED</span>
          </div>
          <div className="bs-panel-body">
            <div className="table-wrap">
              <table className="bs-table">
                <caption>Cross-module exceptions requiring operator attention</caption>
                <thead>
                  <tr>
                    <th scope="col">Module</th>
                    <th scope="col">Exception</th>
                    <th scope="col">Action</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="row-danger">
                    <td>Customs</td>
                    <td>MSCU8492014 missing EUR.1 &amp; SAD</td>
                    <td><Link href="/imports" style={{ color: "var(--bs-primary)", fontWeight: 600 }}>Open Gate &rarr;</Link></td>
                  </tr>
                  <tr className="row-danger">
                    <td>B2B Credit</td>
                    <td>RET-IT-02 overdue 60d+ AR hold</td>
                    <td><Link href="/b2b" style={{ color: "var(--bs-primary)", fontWeight: 600 }}>Credit Desk &rarr;</Link></td>
                  </tr>
                  <tr className="row-warning">
                    <td>Pricing</td>
                    <td>QT-2026-101 margin below 28% target</td>
                    <td><Link href="/b2b" style={{ color: "var(--bs-primary)", fontWeight: 600 }}>Approve &rarr;</Link></td>
                  </tr>
                  <tr className="row-warning">
                    <td>Hal Far WMS</td>
                    <td>{snap?.kpis.misSlottedSkus ?? 1} mis-slotted fast mover(s)</td>
                    <td><Link href="/wms" style={{ color: "var(--bs-primary)", fontWeight: 600 }}>Open WMS &rarr;</Link></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="bs-panel panel-success">
          <div className="bs-panel-heading">
            <span>Recent Immutable SHA-256 Audit Feed</span>
            <span className="bs-label label-success">HASH-CHAINED</span>
          </div>
          <div className="bs-panel-body">
            <div className="table-wrap">
              <table className="bs-table">
                <caption>Latest append-only audit events</caption>
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col">Role</th>
                    <th scope="col">Action</th>
                    <th scope="col">Hash</th>
                  </tr>
                </thead>
                <tbody>
                  {(snap?.auditRecent ?? []).slice(0, 5).map((a) => (
                    <tr key={a.seq}>
                      <td className="num">{a.seq}</td>
                      <td><span className="bs-label label-info">{a.actorRole}</span></td>
                      <td className="mono" style={{ fontSize: "0.75rem" }}>{a.action}</td>
                      <td className="mono" style={{ fontSize: "0.74rem" }}>{a.entryHash.slice(0, 10)}...</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <details>
        <summary>Does SportsTrade OS use real company or customer data?</summary>
        <p>No. Every entity, EORI code, container, SKU, and benchmark KPI is strictly synthetic.</p>
      </details>
      <details>
        <summary>How does persistence work on Vercel Hobby vs Postgres?</summary>
        <p>Ships full Prisma schema and append-only PostgreSQL trigger migrations, with an isomorphic seeded store for zero-env Vercel Hobby demos.</p>
      </details>
    </ErpShell>
  );
}
