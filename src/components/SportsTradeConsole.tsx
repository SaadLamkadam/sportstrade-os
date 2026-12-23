"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Anchor,
  ShieldCheck,
  TrendingUp,
  Layers,
  Truck,
  AlertTriangle,
  FileCode2,
} from "lucide-react";

type Role = "admin" | "buyer" | "retailer" | "warehouse";
type ThemeMode = "auto" | "light" | "dark";

interface Snapshot {
  timestampUtc: string;
  entityName: string;
  eori: string;
  hub: string;
  kpis: {
    totalOnHand: number;
    totalAvailable: number;
    activeContainers: number;
    openCreditHolds: number;
    pendingQuoteApprovals: number;
    misSlottedSkus: number;
    auditChainValid: boolean;
    auditChainLength: number;
    auditHeadHash: string;
  };
  inventory: Array<{
    sku: string;
    title: string;
    size: string;
    color: string;
    warehouseBin: string;
    abcZone: string;
    unitLandedCostEur: string;
    onHand: number;
    reserved: number;
    allocated: number;
    available: number;
  }>;
  suppliers: Array<{
    code: string;
    name: string;
    country: string;
    otifPct: number;
    leadTimeMeanDays: number;
    defectRatePct: number;
    compositeScore: number;
    tier: string;
  }>;
  containers: Array<{
    containerNo: string;
    originPort: string;
    etaUtc: string;
    customsCleared: boolean;
    risk: { riskScore: number; band: string; recommendedBufferDays: number };
    documents: Array<{ code: string; verified: boolean }>;
  }>;
  retailers: Array<{
    accountCode: string;
    name: string;
    country: string;
    exposure: {
      totalExposureEur: string;
      creditLimitEur: string;
      utilizationPct: number;
      overdue60dPlusEur: string;
      onHold: boolean;
      holdReason: string | null;
    };
  }>;
  quotes: Array<{
    id: string;
    accountCode: string;
    sku: string;
    quantity: number;
    pocketPriceEur: string;
    pocketMarginPct: number;
    status: string;
    approvalReason: string | null;
  }>;
  slotting: Array<{
    sku: string;
    size: string;
    currentBin: string;
    currentZone: string;
    recommendedZone: string;
    monthlyPicks: number;
    misSlotted: boolean;
  }>;
  wavePreview: {
    waveId: string;
    totalLines: number;
    totalUnits: number;
    estimatedTravelMetersBaseline: number;
    estimatedTravelMetersSerpentine: number;
    travelReductionPct: number;
  };
  flags: Array<{ key: string; description: string; enabled: boolean; rolloutPct: number }>;
  auditRecent: Array<{
    seq: number;
    timestampUtc: string;
    actorRole: string;
    action: string;
    entityId: string;
    entryHash: string;
  }>;
  metrics: {
    requestsTotal: number;
    idempotencyReplays: number;
    idempotencyConflicts: number;
    customsHolds: number;
    marginOverrides: number;
    fraudBlocks: number;
  };
}

export function SportsTradeConsole() {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [role, setRole] = useState<Role>("admin");
  const [theme, setTheme] = useState<ThemeMode>("auto");
  const [fxScenario, setFxScenario] = useState<"BASE_EUR_USD_108" | "USD_SPIKE_100" | "EUR_STRONG_115">("BASE_EUR_USD_108");
  const [ftaOn, setFtaOn] = useState(false);
  const [statusMsg, setStatusMsg] = useState("Ready: Click any action to inspect live JSON or RFC 7807 response.");
  const [receipt, setReceipt] = useState("Click any action button below to run against the live API and inspect the JSON receipt.");
  const [loading, setLoading] = useState(false);

  const loadSnapshot = async () => {
    const res = await fetch("/api/v1/state", { cache: "no-store" });
    if (res.ok) {
      setSnap(await res.json());
    }
  };

  useEffect(() => {
    void loadSnapshot();
  }, []);

  useEffect(() => {
    if (theme === "auto") {
      document.documentElement.removeAttribute("data-theme");
    } else {
      document.documentElement.setAttribute("data-theme", theme);
    }
  }, [theme]);

  const callApi = async (
    label: string,
    url: string,
    opts?: { method?: "GET" | "POST"; body?: Record<string, unknown>; idempotencyKey?: string },
  ) => {
    setLoading(true);
    try {
      const headers: Record<string, string> = {
        "x-trade-role": role,
      };
      if (opts?.method === "POST") {
        headers["content-type"] = "application/json";
        headers["idempotency-key"] = opts.idempotencyKey ?? `ui-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      }
      const res = await fetch(url, {
        method: opts?.method ?? "GET",
        headers,
        body: opts?.body ? JSON.stringify(opts.body) : undefined,
      });
      const json = await res.json();
      if (json.snapshot) {
        setSnap(json.snapshot);
      }
      const { snapshot: _omitted, ...display } = json;
      void _omitted;
      setReceipt(JSON.stringify(display, null, 2));
      setStatusMsg(`${label} -> HTTP ${res.status} (role: ${role})`);
    } finally {
      setLoading(false);
    }
  };

  const cycleTheme = () => {
    const order: ThemeMode[] = ["auto", "light", "dark"];
    setTheme(order[(order.indexOf(theme) + 1) % order.length]);
  };

  return (
    <>
      <a href="#main" className="skip-link">
        Skip to main content
      </a>

      {/* Material Royal Blue AppBar */}
      <header className="navbar-material">
        <div className="navbar-inner">
          <a href="#overview" className="brand-mark">
            <Anchor size={18} aria-hidden="true" />
            <span>SPORTSTRADE.OS</span>
          </a>
          <nav aria-label="Primary navigation">
            <ul className="nav-controls">
              <li>
                <label htmlFor="role-switcher" className="sr-only">
                  Active RBAC Role
                </label>
                <select
                  id="role-switcher"
                  value={role}
                  onChange={(e) => setRole(e.target.value as Role)}
                  aria-label="Active RBAC demo role"
                >
                  <option value="admin">Role: admin</option>
                  <option value="buyer">Role: buyer</option>
                  <option value="retailer">Role: retailer</option>
                  <option value="warehouse">Role: warehouse</option>
                </select>
              </li>
              <li>
                <button type="button" onClick={cycleTheme} aria-label={`Theme: ${theme} (click to switch)`}>
                  Theme: {theme}
                </button>
              </li>
              <li>
                <a href="/api/v1/openapi.json">OpenAPI 3.1</a>
              </li>
              <li>
                <Link href="/login">Sign In</Link>
              </li>
            </ul>
          </nav>
        </div>
      </header>

      {/* Bootstrap 3 Breadcrumb Bar */}
      <div className="breadcrumb-bar">
        <div className="breadcrumb-inner">
          <div>
            <strong>Valletta Athletic Imports Ltd [SYNTHETIC]</strong> / EORI <span className="mono">MT99204100SYNTH</span> / Marsaxlokk Freeport (MTMAR) &rarr; Hal Far WMS
          </div>
          <div>
            <span className={`bs-label ${snap?.kpis.auditChainValid ? "label-success" : "label-warning"}`}>
              AUDIT: {snap?.kpis.auditChainValid ? "VERIFIED" : "CHECKING"}
            </span>
          </div>
        </div>
      </div>

      <div className="shell">
        <div className="erp-layout">
          {/* Dark Slate AdminLTE / CoreUI Left Sidebar */}
          <aside className="erp-sidebar" aria-label="ERP Module Navigation">
            <div className="sidebar-hdr">ERP &amp; WMS Modules</div>
            <ul className="sidebar-nav">
              <li>
                <a href="#overview" className="active-link">
                  <span>Overview &amp; Receipt</span>
                  <span className="bs-label label-primary">LIVE</span>
                </a>
              </li>
              <li>
                <a href="#trade-customs">
                  <span>1. Import &amp; Customs</span>
                  <span className="bs-label label-warning">MTMAR</span>
                </a>
              </li>
              <li>
                <a href="#b2b-pricing">
                  <span>2. B2B Credit &amp; Margin</span>
                  <span className="bs-label label-danger">{snap?.kpis.openCreditHolds ?? 1} HOLD</span>
                </a>
              </li>
              <li>
                <a href="#inventory-wms">
                  <span>3. Ledger &amp; Hal Far WMS</span>
                  <span className="bs-label label-success">{snap?.kpis.totalOnHand ?? 0}u</span>
                </a>
              </li>
              <li>
                <a href="#governance">
                  <span>4. Fraud &amp; Feature Flags</span>
                  <span className="bs-label label-info">SHIELD</span>
                </a>
              </li>
              <li>
                <a href="#case-studies">
                  <span>5. Case Studies</span>
                  <span className="bs-label label-primary">KPI</span>
                </a>
              </li>
            </ul>
          </aside>

          {/* Main Dashboard Workspace */}
          <main id="main">
            <div className="bs-alert-info" role="note">
              <strong>Synthetic Data &amp; Scope:</strong> All companies, EORI numbers, containers, SKUs, and KPIs are strictly synthetic. Switch roles in the blue header bar to test live RBAC (<code>403 ST-1013</code> on unauthorized actions).
            </div>

            {/* 4 Vivid Colored AdminLTE / Material KPI Stat Tiles */}
            <section id="overview" aria-labelledby="hero-title">
              <div className="kpi-strip">
                <div className="kpi-tile kpi-tile-blue">
                  <div className="kpi-tile-body">
                    <div className="kpi-tile-val">{snap?.kpis.totalOnHand ?? 0}</div>
                    <div className="kpi-tile-lbl">Hal Far On-Hand Units (ATP: {snap?.kpis.totalAvailable ?? 0})</div>
                  </div>
                  <a href="#inventory-wms" className="kpi-tile-foot">View Size-Color Matrix &rarr;</a>
                </div>

                <div className="kpi-tile kpi-tile-green">
                  <div className="kpi-tile-body">
                    <div className="kpi-tile-val">{snap?.kpis.auditChainValid ? "VERIFIED" : "CHECK"}</div>
                    <div className="kpi-tile-lbl">SHA-256 Audit Chain ({snap?.kpis.auditChainLength ?? 0} events)</div>
                  </div>
                  <a href="#receipt-panel" className="kpi-tile-foot">Inspect Hash Chain &rarr;</a>
                </div>

                <div className="kpi-tile kpi-tile-amber">
                  <div className="kpi-tile-body">
                    <div className="kpi-tile-val">{snap?.kpis.activeContainers ?? 0} MTMAR</div>
                    <div className="kpi-tile-lbl">Inbound Containers &amp; Customs</div>
                  </div>
                  <a href="#trade-customs" className="kpi-tile-foot">Open Customs Gate &rarr;</a>
                </div>

                <div className="kpi-tile kpi-tile-red">
                  <div className="kpi-tile-body">
                    <div className="kpi-tile-val">{snap?.kpis.openCreditHolds ?? 0} HOLD</div>
                    <div className="kpi-tile-lbl">B2B Credit ({snap?.kpis.pendingQuoteApprovals ?? 0} margin approvals)</div>
                  </div>
                  <a href="#b2b-pricing" className="kpi-tile-foot">Review Credit Queue &rarr;</a>
                </div>
              </div>

              {/* Primary Hero Panel */}
              <div className="bs-panel panel-primary">
                <div className="bs-panel-heading">
                  <span>SPORTSTRADE OS COMMAND CENTER</span>
                  <span className="mono" style={{ fontSize: "0.75rem" }}>DECIMAL(19,4) | UTC | IDEMPOTENT</span>
                </div>
                <div className="bs-panel-body">
                  <h1 id="hero-title">Import, B2B, B2C &amp; WMS control in one audited ledger.</h1>
                  <p>
                    End-to-end sports trade platform built for Malta Freeport operations. Includes exact landed cost math, HS TARIC duties, event-sourced stock, B2B credit holds, serpentine WMS waves, and B2C fraud scoring.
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
                    <a href="/demo/sportstrade-os-90s-demo.mp4" className="btn btn-bs-success">
                      Watch 90s Demo Video
                    </a>
                    <a href="https://github.com/SaadLamkadam/sportstrade-os" className="btn">
                      GitHub Repo
                    </a>
                  </div>
                </div>
              </div>

              {/* Live JSON & RFC 7807 Receipt Panel */}
              <div id="receipt-panel" className="bs-panel panel-info">
                <div className="bs-panel-heading">
                  <span>Live API Receipt &amp; RFC 7807 Inspector</span>
                  <span className="bs-label label-info">{statusMsg}</span>
                </div>
                <div className="bs-panel-body">
                  <pre className="receipt" aria-live="polite">{receipt}</pre>
                </div>
              </div>
            </section>

            {/* Module 1: Import, Landed Cost & Customs */}
            <section id="trade-customs" aria-labelledby="trade-heading">
              <div className="two-col">
                <div className="bs-panel panel-info">
                  <div className="bs-panel-heading">
                    <h2 id="trade-heading" style={{ fontSize: "0.95rem", margin: 0 }}>1A. CIF Malta Landed Cost Engine</h2>
                    <span className="bs-label label-primary">HS 6404.11.00</span>
                  </div>
                  <div className="bs-panel-body">
                    <p>Exact 4-decimal BigInt allocation across FOB, Ocean Freight, Duty, and Port THC with zero penny drift.</p>
                    <div className="mono" style={{ fontSize: "0.76rem", marginTop: "0.4rem" }}>
                      <strong>Cost Breakdown (Base Scenario: EUR 40,816.32)</strong>
                    </div>
                    <div className="bs-progress" aria-label="Landed cost breakdown">
                      <div className="bs-progress-seg" style={{ width: "62%", background: "#1d5fa7" }}>FOB 62%</div>
                      <div className="bs-progress-seg" style={{ width: "14%", background: "#0e6ba8" }}>FRT</div>
                      <div className="bs-progress-seg" style={{ width: "14%", background: "#9a4406" }}>DUTY</div>
                      <div className="bs-progress-seg" style={{ width: "10%", background: "#2b7a3b" }}>THC</div>
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", alignItems: "flex-end", marginTop: "0.75rem" }}>
                      <div>
                        <label htmlFor="fx-select" className="field-label">FX Scenario</label>
                        <select
                          id="fx-select"
                          className="field-input"
                          value={fxScenario}
                          onChange={(e) => setFxScenario(e.target.value as typeof fxScenario)}
                        >
                          <option value="BASE_EUR_USD_108">Base (EUR/USD 1.08)</option>
                          <option value="USD_SPIKE_100">USD Spike (Parity 1.00)</option>
                          <option value="EUR_STRONG_115">Strong EUR (1.15)</option>
                        </select>
                      </div>
                      <label style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem", minHeight: "44px", fontSize: "0.84rem", fontWeight: 600, color: "var(--ink)", cursor: "pointer" }}>
                        <input type="checkbox" checked={ftaOn} onChange={(e) => setFtaOn(e.target.checked)} />
                        Apply EUR.1 FTA (0% Duty)
                      </label>
                    </div>
                    <div className="actions">
                      <button
                        type="button"
                        className="btn btn-bs-info"
                        disabled={loading}
                        onClick={() =>
                          callApi("Calculate CIF Malta landed cost", "/api/v1/landed-cost/calculate", {
                            method: "POST",
                            body: { scenario: fxScenario, hasFtaCertificate: ftaOn },
                          })
                        }
                      >
                        Run Landed Cost Calculation
                      </button>
                    </div>
                  </div>
                </div>

                <div className="bs-panel panel-warning">
                  <div className="bs-panel-heading">
                    <span>1B. Malta Freeport Customs Gate (MTMAR)</span>
                    <span className="bs-label label-warning">CHECKLIST GATE</span>
                  </div>
                  <div className="bs-panel-body">
                    <div className="table-wrap">
                      <table className="bs-table">
                        <caption>Active synthetic containers routed to MTMAR</caption>
                        <thead>
                          <tr>
                            <th scope="col">Container</th>
                            <th scope="col">Risk</th>
                            <th scope="col">Docs</th>
                            <th scope="col">Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {snap?.containers.map((c) => {
                            const verifiedCount = c.documents.filter((d) => d.verified).length;
                            return (
                              <tr key={c.containerNo} className={c.customsCleared ? "row-success" : c.risk.band === "HIGH" ? "row-danger" : ""}>
                                <td className="mono">{c.containerNo}</td>
                                <td>
                                  <span className={`bs-label ${c.risk.band === "HIGH" ? "label-danger" : "label-success"}`}>
                                    {c.risk.riskScore}/100 ({c.risk.band})
                                  </span>
                                </td>
                                <td className="num">{verifiedCount}/{c.documents.length}</td>
                                <td>{c.customsCleared ? "Cleared" : "Held"}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    <div className="actions">
                      <button
                        type="button"
                        className="btn btn-bs-warning"
                        disabled={loading}
                        onClick={() =>
                          callApi("Attempt incomplete customs release", "/api/v1/containers/clearance", {
                            method: "POST",
                            body: { containerNo: "MSCU8492014 [SYNTH]", verifyMissingDocs: false },
                          })
                        }
                      >
                        Test Gate (Expect 422 ST-2001)
                      </button>
                      <button
                        type="button"
                        className="btn btn-bs-success"
                        disabled={loading}
                        onClick={() =>
                          callApi("Verify docs & clear container", "/api/v1/containers/clearance", {
                            method: "POST",
                            body: { containerNo: "MSCU8492014 [SYNTH]", verifyMissingDocs: true },
                          })
                        }
                      >
                        Verify EUR.1/SAD &amp; Clear
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bs-panel panel-success">
                <div className="bs-panel-heading">
                  <span>1C. Supplier Scorecard (OTIF, Lead-Time Variance &amp; AQL Defects)</span>
                  <span className="bs-label label-success">SCORECARD</span>
                </div>
                <div className="bs-panel-body">
                  <div className="table-wrap">
                    <table className="bs-table">
                      <caption>Weighted supplier reliability metrics [SYNTHETIC]</caption>
                      <thead>
                        <tr>
                          <th scope="col">Supplier</th>
                          <th scope="col">Country</th>
                          <th scope="col">OTIF %</th>
                          <th scope="col">Lead Time (d)</th>
                          <th scope="col">Defect %</th>
                          <th scope="col">Score</th>
                          <th scope="col">Tier</th>
                        </tr>
                      </thead>
                      <tbody>
                        {snap?.suppliers.map((s) => (
                          <tr key={s.code} className={s.tier === "A-Preferred" ? "row-success" : s.tier === "C-Probation" ? "row-warning" : ""}>
                            <td>{s.name}</td>
                            <td>{s.country}</td>
                            <td className="num">{s.otifPct}%</td>
                            <td className="num">{s.leadTimeMeanDays}</td>
                            <td className="num">{s.defectRatePct}%</td>
                            <td className="num">{s.compositeScore}</td>
                            <td>
                              <span className={`bs-label ${s.tier === "A-Preferred" ? "label-success" : s.tier === "C-Probation" ? "label-warning" : "label-info"}`}>
                                {s.tier}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </section>

            {/* Module 2: B2B Credit & Price Waterfall */}
            <section id="b2b-pricing" aria-labelledby="b2b-heading">
              <div className="two-col">
                <div className="bs-panel panel-danger">
                  <div className="bs-panel-heading">
                    <h2 id="b2b-heading" style={{ fontSize: "0.95rem", margin: 0 }}>2A. B2B Credit Risk Exposure</h2>
                    <span className="bs-label label-danger">AR AGEING</span>
                  </div>
                  <div className="bs-panel-body">
                    <div className="table-wrap">
                      <table className="bs-table">
                        <caption>Retailer credit limits &amp; 60d+ overdue holds</caption>
                        <thead>
                          <tr>
                            <th scope="col">Account</th>
                            <th scope="col">Exposure / Limit</th>
                            <th scope="col">Util %</th>
                            <th scope="col">Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {snap?.retailers.map((r) => (
                            <tr key={r.accountCode} className={r.exposure.onHold ? "row-danger" : "row-success"}>
                              <td>{r.name}</td>
                              <td className="num">EUR {r.exposure.totalExposureEur} / {r.exposure.creditLimitEur}</td>
                              <td className="num">{r.exposure.utilizationPct}%</td>
                              <td>
                                <span className={`bs-label ${r.exposure.onHold ? "label-danger" : "label-success"}`}>
                                  {r.exposure.onHold ? "HOLD" : "OPEN"}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="actions">
                      <button
                        type="button"
                        className="btn btn-bs-primary"
                        disabled={loading}
                        onClick={() =>
                          callApi("Submit healthy B2B quote", "/api/v1/b2b/quotes", {
                            method: "POST",
                            body: { accountCode: "RET-MT-01", quantity: 20, volumeDiscountRate: "0.08" },
                          })
                        }
                      >
                        <TrendingUp size={16} aria-hidden="true" />
                        Submit Quote (RET-MT-01)
                      </button>
                      <button
                        type="button"
                        className="btn btn-bs-danger"
                        disabled={loading}
                        onClick={() =>
                          callApi("Test credit hold block", "/api/v1/b2b/quotes", {
                            method: "POST",
                            body: { accountCode: "RET-IT-02", quantity: 10 },
                          })
                        }
                      >
                        Test Credit Hold (RET-IT-02)
                      </button>
                    </div>
                  </div>
                </div>

                <div className="bs-panel panel-warning">
                  <div className="bs-panel-heading">
                    <span>2B. Price Waterfall &amp; Margin Guardrail</span>
                    <span className="bs-label label-warning">ADMIN RBAC</span>
                  </div>
                  <div className="bs-panel-body">
                    <div className="mono" style={{ fontSize: "0.76rem" }}>
                      <strong>Target Margin Floor: 28% | Hard Floor: 18%</strong>
                    </div>
                    <div className="bs-progress" aria-label="Price waterfall bar">
                      <div className="bs-progress-seg" style={{ width: "61%", background: "#1d5fa7" }}>Landed 61%</div>
                      <div className="bs-progress-seg" style={{ width: "14%", background: "#9a4406" }}>Disc 14%</div>
                      <div className="bs-progress-seg" style={{ width: "25%", background: "#2b7a3b" }}>Margin 25%</div>
                    </div>
                    <div className="table-wrap">
                      <table className="bs-table">
                        <caption>Quotes requiring margin override approval</caption>
                        <thead>
                          <tr>
                            <th scope="col">Quote</th>
                            <th scope="col">Pocket EUR</th>
                            <th scope="col">Margin %</th>
                            <th scope="col">Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {snap?.quotes.map((q) => (
                            <tr key={q.id} className={q.status === "PENDING_APPROVAL" ? "row-warning" : "row-success"}>
                              <td className="mono">{q.id}</td>
                              <td className="num">{q.pocketPriceEur}</td>
                              <td className="num">{q.pocketMarginPct}%</td>
                              <td>
                                <span className={`bs-label ${q.status === "PENDING_APPROVAL" ? "label-warning" : "label-success"}`}>
                                  {q.status}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="actions">
                      <button
                        type="button"
                        className="btn btn-bs-success"
                        disabled={loading}
                        onClick={() =>
                          callApi("Admin margin override approval", "/api/v1/b2b/quotes/approve", {
                            method: "POST",
                            body: { quoteId: "QT-2026-101", reason: "Strategic Malta club launch allocation approved" },
                          })
                        }
                      >
                        Approve QT-2026-101 (admin only)
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Module 3: Ledger, Replenishment & WMS */}
            <section id="inventory-wms" aria-labelledby="wms-heading">
              <div className="bs-panel panel-primary">
                <div className="bs-panel-heading">
                  <h2 id="wms-heading" style={{ fontSize: "0.95rem", margin: 0 }}>3A. Event-Sourced Size-Color Inventory Ledger</h2>
                  <span className="mono" style={{ fontSize: "0.75rem" }}>HAL FAR DC</span>
                </div>
                <div className="bs-panel-body">
                  <div className="table-wrap">
                    <table className="bs-table">
                      <caption>Live SKU-Size-Color stock projection (immutable ledger)</caption>
                      <thead>
                        <tr>
                          <th scope="col">SKU</th>
                          <th scope="col">Size / Color</th>
                          <th scope="col">Bin / Zone</th>
                          <th scope="col">On Hand</th>
                          <th scope="col">Reserved</th>
                          <th scope="col">Allocated</th>
                          <th scope="col">Available</th>
                        </tr>
                      </thead>
                      <tbody>
                        {snap?.inventory.map((v) => (
                          <tr key={`${v.sku}-${v.size}-${v.color}`}>
                            <td className="mono">{v.sku}</td>
                            <td>{v.size} / {v.color}</td>
                            <td className="mono">{v.warehouseBin} ({v.abcZone})</td>
                            <td className="num">{v.onHand}</td>
                            <td className="num">{v.reserved}</td>
                            <td className="num">{v.allocated}</td>
                            <td className="num"><strong>{v.available}</strong></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="actions">
                    <button
                      type="button"
                      className="btn btn-bs-primary"
                      disabled={loading}
                      onClick={() =>
                        callApi("Reserve 5 units (idempotent)", "/api/v1/inventory/events", {
                          method: "POST",
                          idempotencyKey: "demo-reserve-eu42-5",
                          body: {
                            eventType: "STOCK_RESERVED",
                            sku: "RUN-CARB-01",
                            size: "EU 42",
                            color: "Harbor Teal",
                            warehouseBin: "HF-A01-02",
                            quantityDelta: 0,
                            reservedDelta: 5,
                            allocatedDelta: 0,
                            referenceId: "ORD-DEMO-42",
                          },
                        })
                      }
                    >
                      <Layers size={16} aria-hidden="true" />
                      Reserve 5x EU 42 (Idempotent)
                    </button>
                    <button
                      type="button"
                      className="btn btn-bs-warning"
                      disabled={loading}
                      onClick={() =>
                        callApi("Mutated replay conflict test", "/api/v1/inventory/events", {
                          method: "POST",
                          idempotencyKey: "demo-reserve-eu42-5",
                          body: {
                            eventType: "STOCK_RESERVED",
                            sku: "RUN-CARB-01",
                            size: "EU 42",
                            color: "Harbor Teal",
                            warehouseBin: "HF-A01-02",
                            quantityDelta: 0,
                            reservedDelta: 99,
                            allocatedDelta: 0,
                            referenceId: "ORD-DEMO-42",
                          },
                        })
                      }
                    >
                      Test Idempotency Conflict (409)
                    </button>
                    <button
                      type="button"
                      className="btn btn-bs-info"
                      disabled={loading}
                      onClick={() =>
                        callApi("Run seasonal replenishment optimizer", "/api/v1/replenishment/optimize", {
                          method: "POST",
                          body: { category: "Footwear", monthIndex0to11: 8, serviceLevelZ: 1.65, currentAvailable: 140, inTransit: 80 },
                        })
                      }
                    >
                      Optimize Replenishment &amp; MOQ
                    </button>
                  </div>
                </div>
              </div>

              <div className="two-col">
                <div className="bs-panel panel-success">
                  <div className="bs-panel-heading">
                    <span>3B. Hal Far Serpentine Wave Picking</span>
                    <span className="bs-label label-success">-{snap?.wavePreview.travelReductionPct ?? 42.2}% TRAVEL</span>
                  </div>
                  <div className="bs-panel-body">
                    <p>
                      Wave <span className="mono">{snap?.wavePreview.waveId}</span> cuts travel from {snap?.wavePreview.estimatedTravelMetersBaseline ?? 90}m to {snap?.wavePreview.estimatedTravelMetersSerpentine ?? 52}m.
                    </p>
                    <div className="actions">
                      <button
                        type="button"
                        className="btn btn-bs-success"
                        disabled={loading}
                        onClick={() =>
                          callApi("Release serpentine WMS wave", "/api/v1/wms/waves", {
                            method: "POST",
                            body: { waveId: "WAVE-HF-2026-12A" },
                          })
                        }
                      >
                        <Truck size={16} aria-hidden="true" />
                        Release Wave &amp; Log Audit
                      </button>
                    </div>
                  </div>
                </div>

                <div className="bs-panel panel-info">
                  <div className="bs-panel-heading">
                    <span>3C. Returns Grading &amp; Refurbishment (RMA)</span>
                    <span className="bs-label label-info">GRADES A-D</span>
                  </div>
                  <div className="bs-panel-body">
                    <p>
                      Route Grade B returns to ozone-refurbish B-Stock Outlet (-25%) or Grade C to supplier defect claim.
                    </p>
                    <div className="actions">
                      <button
                        type="button"
                        className="btn btn-bs-info"
                        disabled={loading}
                        onClick={() =>
                          callApi("Grade B refurbish RMA", "/api/v1/returns/grade", {
                            method: "POST",
                            body: { rmaNumber: "RMA-2026-771", grade: "GRADE_B_REFURBISH", quantity: 2 },
                          })
                        }
                      >
                        Grade B (Refurbish)
                      </button>
                      <button
                        type="button"
                        className="btn btn-bs-warning"
                        disabled={loading}
                        onClick={() =>
                          callApi("Grade C supplier defect claim", "/api/v1/returns/grade", {
                            method: "POST",
                            body: { rmaNumber: "RMA-2026-772", grade: "GRADE_C_DEFECT_CLAIM", quantity: 3 },
                          })
                        }
                      >
                        Grade C (Defect Claim)
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Module 4: B2C Fraud & Feature Flags */}
            <section id="governance" aria-labelledby="gov-heading">
              <div className="two-col">
                <div className="bs-panel panel-danger">
                  <div className="bs-panel-heading">
                    <h2 id="gov-heading" style={{ fontSize: "0.95rem", margin: 0 }}>4A. B2C Fraud &amp; Chargeback Shield</h2>
                    <span className="bs-label label-danger">RISK SCORER</span>
                  </div>
                  <div className="bs-panel-body">
                    <p>Detects IP/BIN mismatches, velocity spikes, freight forwarders, and multi-size footwear sweeps.</p>
                    <div className="actions">
                      <button
                        type="button"
                        className="btn btn-bs-success"
                        disabled={loading}
                        onClick={() =>
                          callApi("Screen normal Malta B2C order", "/api/v1/b2c/checkout-screen", {
                            method: "POST",
                            body: { preset: "normal" },
                          })
                        }
                      >
                        Screen Normal Order (APPROVE)
                      </button>
                      <button
                        type="button"
                        className="btn btn-bs-danger"
                        disabled={loading}
                        onClick={() =>
                          callApi("Screen size-sweep fraud order", "/api/v1/b2c/checkout-screen", {
                            method: "POST",
                            body: { preset: "size-sweep-risk" },
                          })
                        }
                      >
                        <AlertTriangle size={16} aria-hidden="true" />
                        Screen Risk Order (BLOCK)
                      </button>
                    </div>
                  </div>
                </div>

                <div className="bs-panel panel-info">
                  <div className="bs-panel-heading">
                    <span>4B. Runtime Feature Flags</span>
                    <span className="bs-label label-primary">ADMIN-AUDITED</span>
                  </div>
                  <div className="bs-panel-body">
                    <div className="table-wrap">
                      <table className="bs-table">
                        <caption>Live feature flags with audit trail</caption>
                        <thead>
                          <tr>
                            <th scope="col">Flag</th>
                            <th scope="col">State</th>
                            <th scope="col">Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {snap?.flags.map((f) => (
                            <tr key={f.key} className={f.enabled ? "row-success" : "row-warning"}>
                              <td className="mono">{f.key}</td>
                              <td>
                                <span className={`bs-label ${f.enabled ? "label-success" : "label-warning"}`}>
                                  {f.enabled ? "ON" : "OFF"}
                                </span>
                              </td>
                              <td>
                                <button
                                  type="button"
                                  className="btn"
                                  disabled={loading}
                                  onClick={() =>
                                    callApi(`Toggle ${f.key}`, "/api/v1/flags", {
                                      method: "POST",
                                      body: { key: f.key, enabled: !f.enabled },
                                    })
                                  }
                                >
                                  Toggle
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Module 5: Synthetic Case Studies & FAQ */}
            <section id="case-studies" aria-labelledby="cases-heading">
              <div className="bs-panel panel-success">
                <div className="bs-panel-heading">
                  <h2 id="cases-heading" style={{ fontSize: "0.95rem", margin: 0 }}>5. Synthetic Before / After Benchmark Case Studies</h2>
                  <span className="bs-label label-success">SIMULATED</span>
                </div>
                <div className="bs-panel-body">
                  <div className="table-wrap">
                    <table className="bs-table">
                      <caption>Reproduced by npm run simulate:kpis for Valletta Athletic Imports Ltd [SYNTHETIC]</caption>
                      <thead>
                        <tr>
                          <th scope="col">Metric</th>
                          <th scope="col">Before (Baseline)</th>
                          <th scope="col">After (SportsTrade OS)</th>
                          <th scope="col">Delta</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr className="row-success">
                          <td>Landed Cost Rounding Variance (EUR / container)</td>
                          <td className="num">EUR 412.80</td>
                          <td className="num">EUR 0.00</td>
                          <td className="num"><strong>-100.0%</strong></td>
                        </tr>
                        <tr>
                          <td>Warehouse Wave Pick Travel (5-line wave)</td>
                          <td className="num">90m</td>
                          <td className="num">{snap?.wavePreview.estimatedTravelMetersSerpentine ?? 52}m</td>
                          <td className="num"><strong>-{snap?.wavePreview.travelReductionPct ?? 42.2}%</strong></td>
                        </tr>
                        <tr className="row-success">
                          <td>Oversell Incidents on Core EU 41-43 Sizes</td>
                          <td className="num">14 / qtr</td>
                          <td className="num">0 / qtr</td>
                          <td className="num"><strong>-100.0%</strong></td>
                        </tr>
                        <tr>
                          <td>Unapproved Margin Leakage Quotes (&lt;28% floor)</td>
                          <td className="num">19.4%</td>
                          <td className="num">0.0%</td>
                          <td className="num"><strong>-100.0%</strong></td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              <details>
                <summary>Does SportsTrade OS use real company or customer data?</summary>
                <p>No. Every entity, EORI code, container, SKU, and KPI is strictly synthetic.</p>
              </details>
              <details>
                <summary>How does persistence work on Vercel Hobby vs Postgres?</summary>
                <p>Ships full Prisma schema and append-only PostgreSQL trigger migrations, with an isomorphic seeded store for zero-env Vercel Hobby demos.</p>
              </details>
            </section>
          </main>
        </div>
      </div>

      <footer>
        <div className="footer-inner">
          <div>
            <h3>SportsTrade OS</h3>
            <p>Bootstrap 3 &amp; Material ERP Classic UI over Next.js 16, TypeScript, Prisma/Postgres, and @saas/backbone.</p>
          </div>
          <div>
            <h3>Documentation &amp; API</h3>
            <a href="/api/v1/openapi.json">OpenAPI 3.1</a>
            <a href="/api/v1/observability">Observability</a>
            <a href="/login">SaaS Auth</a>
            <a href="/account">Account</a>
          </div>
          <div>
            <h3>Governance</h3>
            <a href="/privacy">Privacy &amp; Cookies</a>
            <a href="/accessibility">Accessibility</a>
          </div>
        </div>
      </footer>
    </>
  );
}
