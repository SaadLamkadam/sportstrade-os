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
  const [statusMsg, setStatusMsg] = useState("Ready. Select any operational action below to inspect the live JSON or RFC 7807 receipt.");
  const [receipt, setReceipt] = useState("Click any action button to run against the live API and inspect the response.");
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

      <header className="site-header">
        <div className="shell header-inner">
          <a href="#overview" className="brand">
            <Anchor size={18} aria-hidden="true" />
            <span>SPORTSTRADE.OS</span>
          </a>
          <nav aria-label="Primary navigation">
            <ul className="nav-list">
              <li><a href="#trade-customs">Import &amp; Customs</a></li>
              <li><a href="#b2b-pricing">B2B Credit</a></li>
              <li><a href="#inventory-wms">Ledger &amp; WMS</a></li>
              <li><a href="#governance">Fraud &amp; Audit</a></li>
              <li><a href="#case-studies">Case Studies</a></li>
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
                <Link href="/login">Sign In</Link>
              </li>
            </ul>
          </nav>
        </div>
      </header>

      <main id="main" className="shell">
        <section id="overview" className="section-band" aria-labelledby="hero-title">
          <div className="hero-grid">
            <div>
              <span className="badge badge-teal">SYNTHETIC MALTA-EU REFERENCE PLATFORM</span>
              <h1 id="hero-title" style={{ marginTop: "0.75rem" }}>
                Import, B2B, B2C &amp; WMS control in one audited ledger.
              </h1>
              <p>
                Built for Valletta Athletic Imports Ltd [SYNTHETIC] (Marsaxlokk Freeport to Hal Far Distribution Centre). Exact 4-decimal BigInt money math, event-sourced size/color stock, HS duty landed cost, B2B credit exposure, serpentine wave picking, and SHA-256 hash-chained audit logs.
              </p>
              <div className="scope-note">
                <strong>Synthetic Data &amp; Scope:</strong> All companies, EORI codes (MT99204100SYNTH), containers, SKUs, and before/after KPIs are strictly synthetic. Role switching above demonstrates live server-side RBAC (403 ST-1013 enforced on unauthorized mutations).
              </div>
              <div className="actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={loading}
                  onClick={() => callApi("Verify SHA-256 audit chain", "/api/v1/audit/verify")}
                >
                  <ShieldCheck size={16} aria-hidden="true" />
                  Get Started: Verify Audit Chain
                </button>
                <a href="/api/v1/openapi.json" className="btn btn-cobalt">
                  <FileCode2 size={16} aria-hidden="true" />
                  OpenAPI 3.1 Spec
                </a>
                <a
                  href="https://github.com/SaadLamkadam/sportstrade-os"
                  className="btn"
                >
                  GitHub Repo
                </a>
              </div>
            </div>

            <aside className="panel" aria-label="Live Malta Freeport Telemetry">
              <span className="badge badge-cobalt">LIVE FREEPORT TELEMETRY</span>
              <div className="kpi-grid">
                <div>
                  <span className="kpi-num">{snap?.kpis.totalOnHand ?? 0}</span>
                  <span className="kpi-label">On-Hand Units (Hal Far)</span>
                </div>
                <div>
                  <span className="kpi-num">{snap?.kpis.totalAvailable ?? 0}</span>
                  <span className="kpi-label">Available To Promise</span>
                </div>
                <div>
                  <span className="kpi-num">{snap?.kpis.activeContainers ?? 0}</span>
                  <span className="kpi-label">Containers (MTMAR)</span>
                </div>
                <div>
                  <span className="kpi-num">{snap?.kpis.openCreditHolds ?? 0}</span>
                  <span className="kpi-label">B2B Credit Holds</span>
                </div>
                <div>
                  <span className="kpi-num">{snap?.kpis.pendingQuoteApprovals ?? 0}</span>
                  <span className="kpi-label">Margin Approvals</span>
                </div>
                <div>
                  <span className="kpi-num" style={{ color: "var(--signal-emerald)" }}>
                    {snap?.kpis.auditChainValid ? "VERIFIED" : "CHECK"}
                  </span>
                  <span className="kpi-label">Audit Chain ({snap?.kpis.auditChainLength ?? 0} events)</span>
                </div>
              </div>
            </aside>
          </div>
        </section>

        <section id="receipt-console" className="section-band" style={{ paddingTop: "1.5rem", paddingBottom: "1.5rem" }} aria-labelledby="receipt-heading">
          <div className="panel-surface">
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "0.5rem" }}>
              <h2 id="receipt-heading" style={{ fontSize: "1.1rem", margin: 0 }}>
                Live API Receipt &amp; RFC 7807 Inspector
              </h2>
              <span className="mono" style={{ fontSize: "0.8rem", color: "var(--signal-emerald)", fontWeight: 600 }}>{statusMsg}</span>
            </div>
            <pre className="receipt" aria-live="polite">{receipt}</pre>
          </div>
        </section>

        <section id="trade-customs" className="section-band" aria-labelledby="trade-heading">
          <h2 id="trade-heading">1. Import, Landed Cost Engine &amp; Malta Freeport Customs Gate</h2>
          <p>
            Calculate exact CIF Malta Freeport landed cost with HS TARIC duties, 18% Malta Import VAT, CBM-weighted freight/THC allocation (zero penny drift), and FX stress scenarios.
          </p>
          <div className="two-col">
            <div className="panel">
              <h3>Landed Cost FX &amp; FTA Simulator</h3>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", marginTop: "0.75rem", alignItems: "flex-end" }}>
                <div>
                  <label htmlFor="fx-select" className="field-label">FX Scenario</label>
                  <select
                    id="fx-select"
                    className="field-input"
                    value={fxScenario}
                    onChange={(e) => setFxScenario(e.target.value as typeof fxScenario)}
                  >
                    <option value="BASE_EUR_USD_108">Base (EUR/USD 1.08)</option>
                    <option value="USD_SPIKE_100">USD Spike Stress (Parity 1.00)</option>
                    <option value="EUR_STRONG_115">Strong EUR (1.15)</option>
                  </select>
                </div>
                <label style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem", minHeight: "44px", fontSize: "0.88rem", color: "var(--ink)", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={ftaOn}
                    onChange={(e) => setFtaOn(e.target.checked)}
                  />
                  Apply EUR.1 FTA Preference (0% Duty)
                </label>
              </div>
              <div className="actions">
                <button
                  type="button"
                  className="btn"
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

            <div className="panel">
              <h3>Container ETA Risk &amp; Customs Checklist Gate</h3>
              <div className="table-wrap">
                <table>
                  <caption>Active synthetic containers routed to Malta Freeport (MTMAR)</caption>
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
                        <tr key={c.containerNo}>
                          <td className="mono">{c.containerNo}</td>
                          <td>
                            <span className={`badge ${c.risk.band === "HIGH" ? "badge-crimson" : "badge-emerald"}`}>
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
                  className="btn btn-amber"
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
                  className="btn"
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

          <div className="panel" style={{ marginTop: "1.25rem" }}>
            <h3>Supplier Scorecard (OTIF, Lead-Time Variance &amp; AQL Defects)</h3>
            <div className="table-wrap">
              <table>
                <caption>Weighted supplier reliability scoring [SYNTHETIC]</caption>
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
                    <tr key={s.code}>
                      <td>{s.name}</td>
                      <td>{s.country}</td>
                      <td className="num">{s.otifPct}%</td>
                      <td className="num">{s.leadTimeMeanDays}</td>
                      <td className="num">{s.defectRatePct}%</td>
                      <td className="num">{s.compositeScore}</td>
                      <td>
                        <span className={`badge ${s.tier === "A-Preferred" ? "badge-emerald" : s.tier === "C-Probation" ? "badge-amber" : "badge-cobalt"}`}>
                          {s.tier}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section id="b2b-pricing" className="section-band" aria-labelledby="b2b-heading">
          <h2 id="b2b-heading">2. B2B Credit Risk Exposure &amp; Price Waterfall Guardrail</h2>
          <p>
            Enforce credit limits and 60d+ overdue holds automatically. Test the Price Waterfall margin guardrail and switch your header role to <code>retailer</code> to verify server-side RBAC blocks override approval with <code>403 ST-1013</code>.
          </p>
          <div className="two-col">
            <div className="panel">
              <h3>Retailer AR Ageing &amp; Credit Exposure</h3>
              <div className="table-wrap">
                <table>
                  <caption>Synthetic Southern EU &amp; Malta B2B retail accounts</caption>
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
                      <tr key={r.accountCode}>
                        <td>{r.name}</td>
                        <td className="num">EUR {r.exposure.totalExposureEur} / {r.exposure.creditLimitEur}</td>
                        <td className="num">{r.exposure.utilizationPct}%</td>
                        <td>
                          <span className={`badge ${r.exposure.onHold ? "badge-crimson" : "badge-emerald"}`}>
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
                  className="btn btn-cobalt"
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
                  className="btn btn-crimson"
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

            <div className="panel">
              <h3>Price Waterfall &amp; Guardrail Approval Queue</h3>
              <div className="table-wrap">
                <table>
                  <caption>Quotes requiring margin guardrail governance</caption>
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
                      <tr key={q.id}>
                        <td className="mono">{q.id}</td>
                        <td className="num">{q.pocketPriceEur}</td>
                        <td className="num">{q.pocketMarginPct}%</td>
                        <td>
                          <span className={`badge ${q.status === "PENDING_APPROVAL" ? "badge-amber" : "badge-emerald"}`}>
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
                  className="btn"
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
        </section>

        <section id="inventory-wms" className="section-band" aria-labelledby="wms-heading">
          <h2 id="wms-heading">3. Event-Sourced Ledger, Replenishment &amp; Hal Far WMS</h2>
          <p>
            Immutable event ledger keyed by SKU, EU size, and color. Prevents oversell atomically and optimizes seasonal safety stock, MOQ carton rounding, serpentine wave picking, and returns grading.
          </p>
          <div className="panel">
            <h3>Size-Color Availability Matrix (Event-Sourced Projection)</h3>
            <div className="table-wrap">
              <table>
                <caption>Hal Far Distribution Centre live stock projection</caption>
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
                className="btn"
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
                className="btn btn-amber"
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
                className="btn btn-cobalt"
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

          <div className="two-col" style={{ marginTop: "1.25rem" }}>
            <div className="panel">
              <h3>Hal Far Serpentine Wave Picking</h3>
              <p>
                Wave <span className="mono">{snap?.wavePreview.waveId}</span>: {snap?.wavePreview.totalLines} lines, {snap?.wavePreview.totalUnits} units. Estimated pick travel reduced from {snap?.wavePreview.estimatedTravelMetersBaseline}m to {snap?.wavePreview.estimatedTravelMetersSerpentine}m (<strong>-{snap?.wavePreview.travelReductionPct}%</strong>).
              </p>
              <div className="actions">
                <button
                  type="button"
                  className="btn"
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

            <div className="panel">
              <h3>Returns Grading &amp; Refurbishment (RMA)</h3>
              <p>
                Route returns to Grade A restock, Grade B ozone-refurbish B-Stock Outlet (-25%), Grade C vendor defect chargeback, or Grade D recycling write-off.
              </p>
              <div className="actions">
                <button
                  type="button"
                  className="btn btn-cobalt"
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
                  className="btn btn-amber"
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
        </section>

        <section id="governance" className="section-band" aria-labelledby="gov-heading">
          <h2 id="gov-heading">4. B2C Fraud Shield, Feature Flags &amp; Audit Trail</h2>
          <div className="two-col">
            <div className="panel">
              <h3>B2C Chargeback &amp; Size-Sweep Risk Shield</h3>
              <p>
                Deterministic risk scoring detects IP/BIN mismatches, high velocity, freight forwarders, and multi-size footwear sweep patterns.
              </p>
              <div className="actions">
                <button
                  type="button"
                  className="btn"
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
                  className="btn btn-crimson"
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

            <div className="panel">
              <h3>Live Feature Flags (Admin-Audited)</h3>
              <div className="table-wrap">
                <table>
                  <caption>Runtime feature flags controlling operational guardrails</caption>
                  <thead>
                    <tr>
                      <th scope="col">Flag</th>
                      <th scope="col">State</th>
                      <th scope="col">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {snap?.flags.map((f) => (
                      <tr key={f.key}>
                        <td className="mono">{f.key}</td>
                        <td>
                          <span className={`badge ${f.enabled ? "badge-emerald" : "badge-amber"}`}>
                            {f.enabled ? "ON" : "OFF"}
                          </span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn"
                            style={{ minHeight: "44px", padding: "0.25rem 0.65rem" }}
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
        </section>

        <section id="case-studies" className="section-band" aria-labelledby="cases-heading">
          <h2 id="cases-heading">Synthetic Before / After Benchmark Case Studies</h2>
          <p>
            Explicitly labelled <strong>SYNTHETIC</strong> simulation output reproduced by <code>npm run simulate:kpis</code> comparing spreadsheet baseline against SportsTrade OS for a mid-size Malta EU sports importer.
          </p>
          <div className="panel">
            <div className="table-wrap">
              <table>
                <caption>Valletta Athletic Imports Ltd [SYNTHETIC] modelled operational deltas</caption>
                <thead>
                  <tr>
                    <th scope="col">Metric</th>
                    <th scope="col">Before (Baseline)</th>
                    <th scope="col">After (SportsTrade OS)</th>
                    <th scope="col">Delta</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Landed Cost Rounding Variance (EUR / container)</td>
                    <td className="num">EUR 412.80</td>
                    <td className="num">EUR 0.00</td>
                    <td className="num">-100.0%</td>
                  </tr>
                  <tr>
                    <td>Warehouse Wave Pick Travel (meters / 5-line wave)</td>
                    <td className="num">90m</td>
                    <td className="num">{snap?.wavePreview.estimatedTravelMetersSerpentine ?? 52}m</td>
                    <td className="num">-{snap?.wavePreview.travelReductionPct ?? 42.2}%</td>
                  </tr>
                  <tr>
                    <td>Oversell Incidents on Core EU 41-43 Sizes</td>
                    <td className="num">14 / quarter</td>
                    <td className="num">0 / quarter</td>
                    <td className="num">-100.0%</td>
                  </tr>
                  <tr>
                    <td>Unapproved Margin Leakage Quotes (&lt;28% floor)</td>
                    <td className="num">19.4%</td>
                    <td className="num">0.0%</td>
                    <td className="num">-100.0%</td>
                  </tr>
                  <tr>
                    <td>Unverified Customs Clearance Demurrage Events</td>
                    <td className="num">6 / year</td>
                    <td className="num">0 / year</td>
                    <td className="num">-100.0%</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section className="section-band" aria-labelledby="faq-heading">
          <h2 id="faq-heading">Architecture FAQ</h2>
          <details>
            <summary>Does SportsTrade OS use real company or customer data?</summary>
            <p>
              No. Every company, EORI code, container number, SKU, and case study KPI is synthetic and explicitly labelled [SYNTHETIC].
            </p>
          </details>
          <details>
            <summary>How does persistence work on Vercel Hobby vs Production Postgres?</summary>
            <p>
              The repository ships a complete PostgreSQL Prisma schema (<code>prisma/schema.prisma</code>) and append-only trigger migrations (<code>supabase/migrations/002_sportstrade_os.sql</code>). When <code>DATABASE_URL</code> is unset on Vercel Hobby demos, the isomorphic seeded store serves deterministic responses with zero 500 errors.
            </p>
          </details>
        </section>
      </main>

      <footer>
        <div className="shell footer-grid">
          <div>
            <h3>SportsTrade OS</h3>
            <p>Synthetic Malta-EU sports import/export, B2B wholesale, B2C, and WMS reference platform.</p>
          </div>
          <div>
            <h3>Architecture &amp; Docs</h3>
            <a href="/api/v1/openapi.json">OpenAPI 3.1</a>
            <a href="/api/v1/observability">Observability</a>
            <a href="/login">SaaS Auth</a>
            <a href="/account">Account Security</a>
          </div>
          <div>
            <h3>Governance &amp; Legal</h3>
            <p>Zero em dashes, decimal money only, explicit UTC, idempotent mutations, MIT licensed.</p>
            <a href="/privacy">Privacy &amp; Cookies</a>
            <a href="/accessibility">Accessibility Statement</a>
          </div>
        </div>
      </footer>
    </>
  );
}
