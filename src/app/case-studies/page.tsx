"use client";

import { ErpShell } from "@/components/ErpShell";
import { useTrade } from "@/components/TradeProvider";

export default function CaseStudiesPage() {
  const { snap } = useTrade();

  return (
    <ErpShell breadcrumb="Portfolio Evidence / Synthetic Case Studies & 90s Demo" showReceipt={false}>
      <div className="bs-panel panel-primary">
        <div className="bs-panel-heading">
          <span>90-Second Product Walkthrough Video</span>
          <span className="bs-label label-info">1280x720 H.264</span>
        </div>
        <div className="bs-panel-body">
          <p>Recorded across all live routes of SportsTrade OS demonstrating import landed cost, customs gating, RBAC margin overrides, event-sourced inventory, serpentine WMS waves, and B2C fraud blocking.</p>
          <video
            controls
            preload="metadata"
            style={{ width: "100%", maxWidth: "52rem", borderRadius: "4px", border: "1px solid var(--border-strong)" }}
            src="/demo/sportstrade-os-90s-demo.mp4"
          >
            Your browser does not support embedded MP4 playback. Download the demo at /demo/sportstrade-os-90s-demo.mp4.
          </video>
        </div>
      </div>

      <div className="bs-panel panel-success">
        <div className="bs-panel-heading">
          <span>Synthetic Before / After Benchmark KPIs</span>
          <span className="bs-label label-success">SIMULATED</span>
        </div>
        <div className="bs-panel-body">
          <div className="table-wrap">
            <table className="bs-table">
              <caption>Reproduced deterministically by npm run simulate:kpis for Valletta Athletic Imports Ltd [SYNTHETIC]</caption>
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
                <tr className="row-success">
                  <td>Unverified Customs Clearance Demurrage Events</td>
                  <td className="num">6 / year</td>
                  <td className="num">0 / year</td>
                  <td className="num"><strong>-100.0%</strong></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </ErpShell>
  );
}
