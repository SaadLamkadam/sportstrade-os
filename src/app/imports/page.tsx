"use client";

import { useState } from "react";
import { ErpShell } from "@/components/ErpShell";
import { useTrade } from "@/components/TradeProvider";

interface LandedLine {
  sku: string;
  hsCode: string;
  quantity: number;
  fobTotalEur: string;
  freightAllocatedEur: string;
  dutyRatePct: string;
  dutyEur: string;
  maltaImportVatEur: string;
  unitLandedExVatEur: string;
}

export default function ImportsPage() {
  const { snap, loading, callApi } = useTrade();
  const [fxScenario, setFxScenario] = useState<"BASE_EUR_USD_108" | "USD_SPIKE_100" | "EUR_STRONG_115">("BASE_EUR_USD_108");
  const [ftaOn, setFtaOn] = useState(false);
  const [calcLines, setCalcLines] = useState<LandedLine[] | null>(null);
  const [calcTotal, setCalcTotal] = useState<string>("40816.32");

  const runLandedCost = async () => {
    const res = await callApi("Calculate CIF Malta landed cost", "/api/v1/landed-cost/calculate", {
      method: "POST",
      body: { scenario: fxScenario, hasFtaCertificate: ftaOn },
    });
    const result = res.result as { totalLandedExVatEur?: string; lines?: LandedLine[] } | undefined;
    if (result?.lines) {
      setCalcLines(result.lines);
    }
    if (result?.totalLandedExVatEur) {
      setCalcTotal(result.totalLandedExVatEur);
    }
  };

  return (
    <ErpShell breadcrumb="Import & Customs / Marsaxlokk Freeport (MTMAR)">
      <div className="bs-panel panel-info">
        <div className="bs-panel-heading">
          <span>CIF Malta Landed Cost &amp; FX Stress Calculator</span>
          <span className="bs-label label-primary">HS 6404 / 9506</span>
        </div>
        <div className="bs-panel-body">
          <p>Exact 4-decimal BigInt allocation across FOB, Ocean Freight, Marine Insurance, HS Duty, Malta 18% Import VAT, and Port THC with zero penny drift.</p>
          <div className="mono" style={{ fontSize: "0.78rem" }}>
            <strong>Total Landed (ex-VAT): EUR {calcTotal}</strong>
          </div>
          <div className="bs-progress" aria-label="Landed cost breakdown">
            <div className="bs-progress-seg" style={{ width: "62%", background: "#1d5fa7" }}>FOB 62%</div>
            <div className="bs-progress-seg" style={{ width: "14%", background: "#0e6ba8" }}>FRT 14%</div>
            <div className="bs-progress-seg" style={{ width: "14%", background: "#9a4406" }}>DUTY 14%</div>
            <div className="bs-progress-seg" style={{ width: "10%", background: "#2b7a3b" }}>THC 10%</div>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.85rem", alignItems: "flex-end", marginTop: "0.75rem" }}>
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
            <label style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem", minHeight: "44px", fontSize: "0.86rem", fontWeight: 600, color: "var(--ink)", cursor: "pointer" }}>
              <input type="checkbox" checked={ftaOn} onChange={(e) => setFtaOn(e.target.checked)} />
              Apply EUR.1 FTA Preference (0% Duty)
            </label>
            <button type="button" className="btn btn-bs-info" disabled={loading} onClick={runLandedCost}>
              Run Landed Cost Calculation
            </button>
          </div>

          {calcLines && (
            <div className="table-wrap" style={{ marginTop: "1rem" }}>
              <table className="bs-table">
                <caption>Per-line exact CIF Malta Freeport landed cost allocation</caption>
                <thead>
                  <tr>
                    <th scope="col">SKU</th>
                    <th scope="col">HS Code</th>
                    <th scope="col">Qty</th>
                    <th scope="col">FOB EUR</th>
                    <th scope="col">Freight EUR</th>
                    <th scope="col">Duty % / EUR</th>
                    <th scope="col">MT VAT 18%</th>
                    <th scope="col">Unit Landed EUR</th>
                  </tr>
                </thead>
                <tbody>
                  {calcLines.map((l) => (
                    <tr key={l.sku}>
                      <td className="mono">{l.sku}</td>
                      <td className="mono">{l.hsCode}</td>
                      <td className="num">{l.quantity}</td>
                      <td className="num">{l.fobTotalEur}</td>
                      <td className="num">{l.freightAllocatedEur}</td>
                      <td className="num">{l.dutyRatePct} ({l.dutyEur})</td>
                      <td className="num">{l.maltaImportVatEur}</td>
                      <td className="num"><strong>{l.unitLandedExVatEur}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <div className="bs-panel panel-warning">
        <div className="bs-panel-heading">
          <span>Container ETA Risk &amp; Malta Freeport Customs Checklist Gate</span>
          <span className="bs-label label-warning">MTMAR GATE</span>
        </div>
        <div className="bs-panel-body">
          <div className="table-wrap">
            <table className="bs-table">
              <caption>Inbound containers with mandatory EU/Malta document verification</caption>
              <thead>
                <tr>
                  <th scope="col">Container</th>
                  <th scope="col">Origin / Route</th>
                  <th scope="col">ETA Risk</th>
                  <th scope="col">Checklist Docs</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {snap?.containers.map((c) => {
                  const verified = c.documents.filter((d) => d.verified).length;
                  return (
                    <tr key={c.containerNo} className={c.customsCleared ? "row-success" : c.risk.band === "HIGH" ? "row-danger" : ""}>
                      <td className="mono"><strong>{c.containerNo}</strong></td>
                      <td>{c.originPort} ({c.routeFlag})</td>
                      <td>
                        <span className={`bs-label ${c.risk.band === "HIGH" ? "label-danger" : "label-success"}`}>
                          {c.risk.riskScore}/100 ({c.risk.band})
                        </span>
                      </td>
                      <td>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.25rem" }}>
                          {c.documents.map((d) => (
                            <span key={d.code} className={`bs-label ${d.verified ? "label-success" : "label-danger"}`}>
                              {d.code}
                            </span>
                          ))}
                        </div>
                        <span className="num" style={{ fontSize: "0.75rem" }}>{verified}/{c.documents.length} verified</span>
                      </td>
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

      <div className="bs-panel panel-success">
        <div className="bs-panel-heading">
          <span>Supplier Scorecard (OTIF, Lead-Time Variance &amp; AQL 2.5 Defects)</span>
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
                    <td className="num"><strong>{s.compositeScore}</strong></td>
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
    </ErpShell>
  );
}
