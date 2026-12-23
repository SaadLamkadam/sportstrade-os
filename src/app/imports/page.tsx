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

const DEFAULT_LINES: LandedLine[] = [
  { sku: "RUN-CARB-01", hsCode: "6404.11.00", quantity: 400, fobTotalEur: "15555.12", freightAllocatedEur: "1267.97", dutyRatePct: "16.90%", dutyEur: "2897.81", maltaImportVatEur: "3611.67", unitLandedExVatEur: "50.16" },
  { sku: "PAD-PRO-09", hsCode: "9506.51.00", quantity: 220, fobTotalEur: "10999.69", freightAllocatedEur: "950.98", dutyRatePct: "4.70%", dutyEur: "577.79", maltaImportVatEur: "2294.75", unitLandedExVatEur: "57.95" },
  { sku: "FBL-MTC-05", hsCode: "9506.62.00", quantity: 600, fobTotalEur: "5444.29", freightAllocatedEur: "1631.05", dutyRatePct: "2.70%", dutyEur: "199.78", maltaImportVatEur: "1366.85", unitLandedExVatEur: "12.66" },
];

export default function ImportsPage() {
  const { snap, loading, callApi } = useTrade();
  const [fxScenario, setFxScenario] = useState<"BASE_EUR_USD_108" | "USD_SPIKE_100" | "EUR_STRONG_115">("BASE_EUR_USD_108");
  const [ftaOn, setFtaOn] = useState(false);
  const [calcLines, setCalcLines] = useState<LandedLine[]>(DEFAULT_LINES);
  const [calcTotal, setCalcTotal] = useState<string>("40816.32");
  const [note, setNote] = useState<string | null>(null);
  const [noteWarn, setNoteWarn] = useState(false);

  const runLandedCost = async () => {
    const res = await callApi("Calculate item import costs", "/api/v1/landed-cost/calculate", {
      method: "POST",
      body: { scenario: fxScenario, hasFtaCertificate: ftaOn },
    });
    const result = res.result as { totalLandedExVatEur?: string; lines?: LandedLine[] } | undefined;
    if (result?.lines) setCalcLines(result.lines);
    if (result?.totalLandedExVatEur) setCalcTotal(result.totalLandedExVatEur);
    setNoteWarn(false);
    setNote(`Updated! Total ship cost is EUR ${result?.totalLandedExVatEur ?? calcTotal} before Malta VAT.`);
  };

  const tryRelease = async (containerNo: string, verifyMissingDocs: boolean) => {
    const res = await callApi("Release container", "/api/v1/containers/clearance", {
      method: "POST",
      body: { containerNo, verifyMissingDocs },
    });
    if (res.code === "ST-2001") {
      setNoteWarn(true);
      setNote("Paused: Some papers are not signed yet. Click Complete Papers & Release when ready.");
    } else if (res.cleared) {
      setNoteWarn(false);
      setNote(`Done! Container ${containerNo} passed customs and is cleared for Hal Far warehouse.`);
    }
  };

  return (
    <ErpShell breadcrumb="Incoming Ships">
      <div className="vx-page-intro">
        <h1>Incoming Ships &amp; Costs</h1>
        <p>See what each shoe really costs after shipping and tax. Check off ship papers before moving goods to the warehouse.</p>
      </div>

      {note && (
        <div className={`vx-notice ${noteWarn ? "vx-notice-warn" : ""}`} role="status">
          {note}
        </div>
      )}

      <section className="vx-card" aria-labelledby="cost-title">
        <h2 id="cost-title">True Cost Per Item</h2>
        <p>Total shipment cost: <strong className="num">EUR {calcTotal}</strong> (before VAT).</p>
        <div className="vx-bar" aria-label="Shipment cost split">
          <div className="vx-bar-seg" style={{ width: "68%", background: "#1d4ed8" }}>Goods 68%</div>
          <div className="vx-bar-seg" style={{ width: "16%", background: "#0f766e" }}>Shipping</div>
          <div className="vx-bar-seg" style={{ width: "16%", background: "#475569" }}>Tax &amp; Port</div>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: "1rem", alignItems: "flex-end", margin: "1rem 0" }}>
          <div>
            <label htmlFor="fx-select" className="field-label">Dollar Exchange Rate</label>
            <select id="fx-select" className="vx-select" value={fxScenario} onChange={(e) => setFxScenario(e.target.value as typeof fxScenario)}>
              <option value="BASE_EUR_USD_108">Normal Rate (1.08)</option>
              <option value="USD_SPIKE_100">Stronger Dollar (+8%)</option>
              <option value="EUR_STRONG_115">Stronger Euro (1.15)</option>
            </select>
          </div>
          <label style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem", minHeight: "44px", fontWeight: 600, color: "var(--ink)", cursor: "pointer" }}>
            <input type="checkbox" checked={ftaOn} onChange={(e) => setFtaOn(e.target.checked)} />
            Include EU Duty-Free Certificate
          </label>
          <button type="button" className="vx-btn vx-btn-primary" disabled={loading} onClick={runLandedCost}>
            Update Item Costs
          </button>
        </div>

        <div className="table-wrap">
          <table className="vx-table">
            <caption>Cost breakdown for each product on this ship</caption>
            <thead>
              <tr>
                <th scope="col">Item Code</th>
                <th scope="col">Qty</th>
                <th scope="col">Factory Cost</th>
                <th scope="col">Shipping</th>
                <th scope="col">Customs Tax</th>
                <th scope="col">Cost Per Unit</th>
              </tr>
            </thead>
            <tbody>
              {calcLines.map((l) => (
                <tr key={l.sku}>
                  <td className="mono">{l.sku}</td>
                  <td className="num">{l.quantity}</td>
                  <td className="num">EUR {l.fobTotalEur}</td>
                  <td className="num">EUR {l.freightAllocatedEur}</td>
                  <td className="num">{l.dutyRatePct} (EUR {l.dutyEur})</td>
                  <td className="num"><strong>EUR {l.unitLandedExVatEur}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="vx-card" aria-labelledby="ship-title">
        <h2 id="ship-title">Ship Paperwork Checklist</h2>
        <p>All 6 papers must be signed before a container can leave Malta Freeport.</p>
        <div className="table-wrap">
          <table className="vx-table">
            <caption>Containers arriving in Malta</caption>
            <thead>
              <tr>
                <th scope="col">Container</th>
                <th scope="col">From</th>
                <th scope="col">Delay Risk</th>
                <th scope="col">Papers Signed</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {(snap?.containers ?? []).map((c) => {
                const verified = c.documents.filter((d) => d.verified).length;
                return (
                  <tr key={c.containerNo}>
                    <td className="mono"><strong>{c.containerNo}</strong></td>
                    <td>{c.originPort}</td>
                    <td>
                      <span className={`vx-status ${c.risk.band === "HIGH" ? "vx-status-bad" : "vx-status-ok"}`}>
                        {c.risk.band === "HIGH" ? "High Risk" : "On Time"}
                      </span>
                    </td>
                    <td className="num">{verified} of {c.documents.length}</td>
                    <td>{c.customsCleared ? "Cleared" : "Waiting"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="vx-actions">
          <button type="button" className="vx-btn" disabled={loading} onClick={() => tryRelease("MSCU8492014 [SYNTH]", false)}>
            Check Missing Papers
          </button>
          <button type="button" className="vx-btn" disabled={loading} onClick={() => tryRelease("MSCU8492014 [SYNTH]", true)}>
            Complete Papers &amp; Release
          </button>
        </div>
      </section>

      <section className="vx-card" aria-labelledby="sup-title">
        <h2 id="sup-title">Supplier Reliability</h2>
        <div className="table-wrap">
          <table className="vx-table">
            <caption>How reliably each factory delivers on time</caption>
            <thead>
              <tr>
                <th scope="col">Supplier</th>
                <th scope="col">Country</th>
                <th scope="col">On Time %</th>
                <th scope="col">Avg Days</th>
                <th scope="col">Faulty %</th>
                <th scope="col">Rating</th>
              </tr>
            </thead>
            <tbody>
              {(snap?.suppliers ?? []).map((s) => (
                <tr key={s.code}>
                  <td>{s.name}</td>
                  <td>{s.country}</td>
                  <td className="num">{s.otifPct}%</td>
                  <td className="num">{s.leadTimeMeanDays}</td>
                  <td className="num">{s.defectRatePct}%</td>
                  <td>
                    <span className={`vx-status ${s.tier === "A-Preferred" ? "vx-status-ok" : "vx-status-warn"}`}>
                      {s.tier}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </ErpShell>
  );
}
