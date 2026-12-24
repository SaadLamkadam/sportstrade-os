"use client";

import { ErpShell } from "@/components/ErpShell";
import { useTrade } from "@/components/TradeProvider";

export default function CaseStudiesPage() {
  const { snap } = useTrade();

  return (
    <ErpShell breadcrumb="Results & Video" showReceipt={false}>
      <section className="card shadow-sm mb-3 st-band-compact" aria-label="Case studies header">
        <h1 className="mb-1">Results &amp; 90-Second Video</h1>
        <p className="text-body-secondary mb-0">
          Watch a short tour of the app and compare simulated before and after KPI results.
        </p>
      </section>

      <section className="row g-3" aria-label="Video and results">
        <div className="col-lg-7">
          <div className="card shadow-sm st-band-workspace h-100">
            <h2 className="mb-3">90-Second Tour Video</h2>
            <video
              controls
              preload="metadata"
              poster="/demo/sportstrade-poster.png"
              className="w-100 rounded border"
              src="/demo/sportstrade-os-90s-demo.mp4"
            >
              Your browser does not support video playback.
            </video>
          </div>
        </div>

        <div className="col-lg-5">
          <div className="card shadow-sm st-band-workspace h-100 d-flex flex-column">
            <h2 className="mb-1">Sample Before &amp; After Results</h2>
            <p className="small text-body-secondary mb-3">
              Simulated results using synthetic Malta importer data.
            </p>
            <div className="table-responsive border rounded mb-3">
              <table className="table table-hover align-middle mb-0">
                <caption className="visually-hidden">Simulated before and after KPIs</caption>
                <thead>
                  <tr>
                    <th scope="col">Business Area</th>
                    <th scope="col" className="text-end">Before</th>
                    <th scope="col" className="text-end">After</th>
                    <th scope="col" className="text-end">Gain</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Cost rounding errors per ship</td>
                    <td className="num text-end">EUR 412.80</td>
                    <td className="num text-end">EUR 0.00</td>
                    <td className="text-end"><span className="st-status st-tone-teal">-100%</span></td>
                  </tr>
                  <tr>
                    <td>Warehouse walking distance</td>
                    <td className="num text-end">90m</td>
                    <td className="num text-end">{snap?.wavePreview.estimatedTravelMetersSerpentine ?? 52}m</td>
                    <td className="text-end"><span className="st-status st-tone-teal">-{snap?.wavePreview.travelReductionPct ?? 42.2}%</span></td>
                  </tr>
                  <tr>
                    <td>Out-of-stock oversell mistakes</td>
                    <td className="num text-end">14 / qtr</td>
                    <td className="num text-end">0 / qtr</td>
                    <td className="text-end"><span className="st-status st-tone-teal">-100%</span></td>
                  </tr>
                  <tr>
                    <td>Unapproved low-profit quotes</td>
                    <td className="num text-end">19.4%</td>
                    <td className="num text-end">0.0%</td>
                    <td className="text-end"><span className="st-status st-tone-teal">-100%</span></td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="d-flex flex-wrap gap-2 mt-auto">
              <a href="/api/v1/openapi.json" className="btn btn-primary">View OpenAPI 3.1 Spec</a>
              <a href="https://github.com/SaadLamkadam/sportstrade-os" className="btn btn-outline-secondary">Open GitHub Repository</a>
            </div>
          </div>
        </div>
      </section>
    </ErpShell>
  );
}
