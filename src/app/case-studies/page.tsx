"use client";

import { ErpShell } from "@/components/ErpShell";
import { useTrade } from "@/components/TradeProvider";

export default function CaseStudiesPage() {
  const { snap } = useTrade();

  return (
    <ErpShell breadcrumb="Results & Video" showReceipt={false}>
      <div className="vx-page-intro">
        <h1>Results &amp; 90-Second Video</h1>
        <p>Watch a short tour of the app. Compare sample before and after results below.</p>
      </div>

      <section className="vx-card" aria-labelledby="vid-title">
        <h2 id="vid-title">90-Second Tour Video</h2>
        <video
          controls
          preload="metadata"
          poster="/demo/sportstrade-poster.png"
          style={{ width: "100%", maxWidth: "52rem", borderRadius: "8px", border: "1px solid var(--border)" }}
          src="/demo/sportstrade-os-90s-demo.mp4"
        >
          Your browser does not support video playback.
        </video>
      </section>

      <section className="vx-card" aria-labelledby="kpi-title">
        <h2 id="kpi-title">Sample Before &amp; After Results</h2>
        <div className="table-wrap">
          <table className="vx-table">
            <caption>Simulated results using sample Malta importer data</caption>
            <thead>
              <tr>
                <th scope="col">Business Area</th>
                <th scope="col">Before</th>
                <th scope="col">After</th>
                <th scope="col">Gain</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Cost rounding errors per ship</td>
                <td className="num">EUR 412.80</td>
                <td className="num">EUR 0.00</td>
                <td className="num"><strong>-100%</strong></td>
              </tr>
              <tr>
                <td>Warehouse walking distance</td>
                <td className="num">90m</td>
                <td className="num">{snap?.wavePreview.estimatedTravelMetersSerpentine ?? 52}m</td>
                <td className="num"><strong>-{snap?.wavePreview.travelReductionPct ?? 42.2}%</strong></td>
              </tr>
              <tr>
                <td>Out-of-stock oversell mistakes</td>
                <td className="num">14 / quarter</td>
                <td className="num">0 / quarter</td>
                <td className="num"><strong>-100%</strong></td>
              </tr>
              <tr>
                <td>Unapproved low-profit quotes</td>
                <td className="num">19.4%</td>
                <td className="num">0.0%</td>
                <td className="num"><strong>-100%</strong></td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="vx-actions">
          <a href="/api/v1/openapi.json" className="vx-btn vx-btn-primary">View OpenAPI 3.1 Spec</a>
          <a href="https://github.com/SaadLamkadam/sportstrade-os" className="vx-btn">Open GitHub Repository</a>
        </div>
      </section>
    </ErpShell>
  );
}
