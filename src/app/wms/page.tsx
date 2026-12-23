"use client";

import { Truck } from "lucide-react";
import { ErpShell } from "@/components/ErpShell";
import { useTrade } from "@/components/TradeProvider";

export default function WmsPage() {
  const { snap, loading, callApi } = useTrade();

  return (
    <ErpShell breadcrumb="Hal Far WMS / Serpentine Waves, ABC Slotting & RMA Returns">
      <div className="bs-panel panel-success">
        <div className="bs-panel-heading">
          <span>Serpentine S-Curve Wave Picking Engine</span>
          <span className="bs-label label-success">-{snap?.wavePreview.travelReductionPct ?? 42.2}% TRAVEL</span>
        </div>
        <div className="bs-panel-body">
          <p>
            Wave <span className="mono">{snap?.wavePreview.waveId}</span> optimizes pick travel from {snap?.wavePreview.estimatedTravelMetersBaseline ?? 90}m baseline to {snap?.wavePreview.estimatedTravelMetersSerpentine ?? 52}m.
          </p>
          <div className="table-wrap">
            <table className="bs-table">
              <caption>Ordered serpentine pick path (odd aisles ascending, even descending)</caption>
              <thead>
                <tr>
                  <th scope="col">Step</th>
                  <th scope="col">Order ID</th>
                  <th scope="col">Zone / Aisle / Bay</th>
                  <th scope="col">Bin</th>
                  <th scope="col">SKU / Size</th>
                  <th scope="col">Qty</th>
                </tr>
              </thead>
              <tbody>
                {(snap?.wavePreview.orderedPicks ?? []).map((p, idx) => (
                  <tr key={`${p.orderId}-${p.sku}`}>
                    <td className="num"><strong>{idx + 1}</strong></td>
                    <td className="mono">{p.orderId}</td>
                    <td className="mono">{p.zone} - A{p.aisle} - B{p.bay}</td>
                    <td className="mono">{p.warehouseBin}</td>
                    <td>{p.sku} ({p.size})</td>
                    <td className="num">{p.qty}</td>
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

      <div className="two-col">
        <div className="bs-panel panel-warning">
          <div className="bs-panel-heading">
            <span>ABC Pareto Velocity &amp; COI Slotting Audit</span>
            <span className="bs-label label-warning">SLOTTING</span>
          </div>
          <div className="bs-panel-body">
            <div className="table-wrap">
              <table className="bs-table">
                <caption>Hal Far pick velocity vs assigned zone</caption>
                <thead>
                  <tr>
                    <th scope="col">SKU / Size</th>
                    <th scope="col">Picks / Mo</th>
                    <th scope="col">Current</th>
                    <th scope="col">Rec.</th>
                  </tr>
                </thead>
                <tbody>
                  {(snap?.slotting ?? []).map((s) => (
                    <tr key={`${s.sku}-${s.size}`} className={s.misSlotted ? "row-warning" : "row-success"}>
                      <td>{s.sku} ({s.size})</td>
                      <td className="num">{s.monthlyPicks}</td>
                      <td className="mono">{s.currentZone}</td>
                      <td>
                        <span className={`bs-label ${s.misSlotted ? "label-warning" : "label-success"}`}>
                          {s.recommendedZone}{s.misSlotted ? " (MOVE)" : " OK"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="bs-panel panel-info">
          <div className="bs-panel-heading">
            <span>Returns Grading &amp; Refurbishment (RMA)</span>
            <span className="bs-label label-info">GRADES A-D</span>
          </div>
          <div className="bs-panel-body">
            <p>Route returned goods to A-Stock restock, B-Stock ozone refurbishment (-25% MSRP), C vendor defect claim, or D recycling.</p>
            <div className="actions">
              <button
                type="button"
                className="btn btn-bs-success"
                disabled={loading}
                onClick={() =>
                  callApi("Grade A restock RMA", "/api/v1/returns/grade", {
                    method: "POST",
                    body: { rmaNumber: "RMA-2026-770", grade: "GRADE_A_RESTOCK", quantity: 1 },
                  })
                }
              >
                Grade A (Restock)
              </button>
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
    </ErpShell>
  );
}
