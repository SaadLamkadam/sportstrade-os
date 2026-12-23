"use client";

import { useState } from "react";
import { ErpShell } from "@/components/ErpShell";
import { useTrade } from "@/components/TradeProvider";

export default function WmsPage() {
  const { snap, loading, callApi } = useTrade();
  const [note, setNote] = useState<string | null>(null);

  const releaseWave = async () => {
    await callApi("Complete pick list", "/api/v1/wms/waves", {
      method: "POST",
      body: { waveId: "WAVE-HF-2026-12A" },
    });
    setNote("Pick list sent to warehouse floor. Fastest route saves 42% walking distance.");
  };

  const gradeReturn = async (grade: "GRADE_A_RESTOCK" | "GRADE_B_REFURBISH" | "GRADE_C_DEFECT_CLAIM", label: string) => {
    const res = await callApi(label, "/api/v1/returns/grade", {
      method: "POST",
      body: { rmaNumber: `RMA-${Date.now().toString().slice(-4)}`, grade, quantity: 2 },
    });
    const d = res.decision as { summary?: string } | undefined;
    setNote(d?.summary ?? `Return graded: ${label}.`);
  };

  return (
    <ErpShell breadcrumb="Picking & Returns">
      <div className="vx-page-intro">
        <h1>Warehouse Picking &amp; Returns</h1>
        <p>Pack orders in the shortest walking order. Sort customer returns back to shelves, outlet, or factory claims.</p>
      </div>

      {note && (
        <div className="vx-notice" role="status">
          {note}
        </div>
      )}

      <section className="vx-card" aria-labelledby="pick-title">
        <h2 id="pick-title">Fastest Walking Route (Hal Far)</h2>
        <p>Cuts walking from <strong className="num">90m</strong> down to <strong className="num">{snap?.wavePreview.estimatedTravelMetersSerpentine ?? 52}m</strong> (saves <strong className="num">{snap?.wavePreview.travelReductionPct ?? 42.2}%</strong>).</p>
        <div className="table-wrap">
          <table className="vx-table">
            <caption>Follow steps 1 to 5 in shelf order</caption>
            <thead>
              <tr>
                <th scope="col">Step</th>
                <th scope="col">Shelf Bin</th>
                <th scope="col">Product</th>
                <th scope="col">Qty</th>
              </tr>
            </thead>
            <tbody>
              {(snap?.wavePreview.orderedPicks ?? []).map((p, idx) => (
                <tr key={`${p.orderId}-${p.sku}`}>
                  <td className="num"><strong>{idx + 1}</strong></td>
                  <td className="mono">{p.warehouseBin}</td>
                  <td>{p.sku} ({p.size})</td>
                  <td className="num">{p.qty}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="vx-actions">
          <button type="button" className="vx-btn vx-btn-primary" disabled={loading} onClick={releaseWave}>
            Send Pick List to Staff
          </button>
        </div>
      </section>

      <div className="vx-two-col">
        <section className="vx-card" aria-labelledby="slot-title">
          <h2 id="slot-title">Shelf Placement Tips</h2>
          <p>Keep the fastest-selling gear nearest the packing table.</p>
          <div className="table-wrap">
            <table className="vx-table">
              <caption>Suggested shelf moves based on monthly picks</caption>
              <thead>
                <tr>
                  <th scope="col">Item</th>
                  <th scope="col">Picks / Mo</th>
                  <th scope="col">Zone</th>
                </tr>
              </thead>
              <tbody>
                {(snap?.slotting ?? []).map((s) => (
                  <tr key={`${s.sku}-${s.size}`}>
                    <td>{s.sku} ({s.size})</td>
                    <td className="num">{s.monthlyPicks}</td>
                    <td>
                      <span className={`vx-status ${s.misSlotted ? "vx-status-warn" : "vx-status-ok"}`}>
                        {s.misSlotted ? `Move to ${s.recommendedZone}` : `Zone ${s.currentZone} OK`}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="vx-card" aria-labelledby="rma-title">
          <h2 id="rma-title">Grade a Customer Return</h2>
          <p>Pick the condition of the returned shoes or gear. Stock updates right away.</p>
          <div className="vx-actions" style={{ flexDirection: "column", alignItems: "stretch" }}>
            <button type="button" className="vx-btn" disabled={loading} onClick={() => gradeReturn("GRADE_A_RESTOCK", "Like New Return")}>
              Like New: Put Back on Shelf
            </button>
            <button type="button" className="vx-btn" disabled={loading} onClick={() => gradeReturn("GRADE_B_REFURBISH", "Open Box Return")}>
              Open Box: Clean &amp; Sell in Outlet (-25%)
            </button>
            <button type="button" className="vx-btn" disabled={loading} onClick={() => gradeReturn("GRADE_C_DEFECT_CLAIM", "Factory Fault Return")}>
              Factory Fault: Claim Supplier Refund
            </button>
          </div>
        </section>
      </div>
    </ErpShell>
  );
}
