"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Gauge, MousePointerClick, ShieldCheck } from "lucide-react";
import { ErpShell } from "@/components/ErpShell";
import { readTelemetry, type TelemetryMetrics } from "@/components/UsabilityTelemetry";
import { evaluateUsabilityReport, type UsabilityAuditReport } from "@/lib/domain/usabilityEngine";
import { exportRowsToCsv } from "@/components/CrudTableControls";

export default function UsabilityLabPage() {
  const [report, setReport] = useState<UsabilityAuditReport>(() => evaluateUsabilityReport());
  const [telemetry, setTelemetry] = useState<TelemetryMetrics | null>(null);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    setTelemetry(readTelemetry());
  }, []);

  const runAudit = async () => {
    const res = await fetch("/api/v1/usability/evaluate", { method: "POST" });
    const json = (await res.json()) as { report?: UsabilityAuditReport };
    if (json.report) setReport(json.report);
    setTelemetry(readTelemetry());
    setNote(`Usability audit complete. Overall score: ${json.report?.overallScore ?? report.overallScore}/100.`);
  };

  return (
    <ErpShell breadcrumb="Usability Lab">
      <section className="card shadow-sm mb-3 st-band-compact" aria-label="Usability header">
        <div className="row g-3 align-items-center">
          <div className="col-lg-7">
            <h1 className="mb-1">Usability Lab &amp; Telemetry</h1>
            <p className="text-body-secondary mb-0">
              Grade 4 persona workflows, Nielsen heuristics, and live Web Vitals telemetry.
            </p>
          </div>
          <div className="col-lg-5 d-flex flex-wrap gap-2 justify-content-lg-end">
            <button type="button" className="btn btn-primary" onClick={runAudit}>
              Get Started: Run Usability Audit
            </button>
            <button
              type="button"
              className="btn btn-outline-secondary"
              onClick={() =>
                exportRowsToCsv(
                  "sportstrade-usability-report.csv",
                  ["Persona", "Mission", "Par Clicks", "Actual Clicks", "Est Seconds", "Score"],
                  report.personas.map((p) => [p.persona, p.mission, p.parClicks, p.actualClicks, p.estSeconds, p.score]),
                )
              }
            >
              Export CSV
            </button>
          </div>
        </div>
      </section>

      {note && (
        <div className="alert alert-success mb-3" role="status">
          {note}
        </div>
      )}

      <section className="row g-3 mb-3" aria-label="Usability metrics">
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Usability Score</div>
              <div className="fs-3 fw-bold num">{report.overallScore} / 100</div>
              <div className="small text-body-secondary">Composite benchmark.</div>
            </div>
            <span className="st-kpi-icon st-tone-teal" aria-hidden="true"><Gauge size={20} /></span>
          </div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Nielsen Heuristics</div>
              <div className="fs-3 fw-bold num">{report.heuristics.filter((h) => h.status === "Pass").length} / 10</div>
              <div className="small text-body-secondary">Observable checks.</div>
            </div>
            <span className="st-kpi-icon st-tone-cobalt" aria-hidden="true"><ShieldCheck size={20} /></span>
          </div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Session Clicks</div>
              <div className="fs-3 fw-bold num">{telemetry?.clicks ?? 0}</div>
              <div className="small text-body-secondary">{telemetry?.rageClicks ?? 0} rage clicks detected.</div>
            </div>
            <span className="st-kpi-icon st-tone-amber" aria-hidden="true"><MousePointerClick size={20} /></span>
          </div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Causal Coverage</div>
              <div className="fs-3 fw-bold num">{report.causalCoveragePct}%</div>
              <div className="small text-body-secondary">{report.statechartReachableStates} reachable states.</div>
            </div>
            <span className="st-kpi-icon st-tone-teal" aria-hidden="true"><CheckCircle2 size={20} /></span>
          </div>
        </div>
      </section>

      <section className="card shadow-sm" aria-label="Usability reports">
        <div className="card-header bg-body-tertiary pt-2 pb-0 px-3">
          <ul className="nav nav-tabs card-header-tabs" role="tablist">
            <li className="nav-item" role="presentation">
              <button className="nav-link active" id="persona-tab" data-bs-toggle="tab" data-bs-target="#persona-pane" type="button" role="tab" aria-controls="persona-pane" aria-selected="true">
                4-Persona Scorecard
              </button>
            </li>
            <li className="nav-item" role="presentation">
              <button className="nav-link" id="nielsen-tab" data-bs-toggle="tab" data-bs-target="#nielsen-pane" type="button" role="tab" aria-controls="nielsen-pane" aria-selected="false">
                Nielsen 10 Heuristics
              </button>
            </li>
          </ul>
        </div>
        <div className="card-body st-band-workspace tab-content">
          <div className="tab-pane fade show active" id="persona-pane" role="tabpanel" aria-labelledby="persona-tab" tabIndex={0}>
            <div className="table-responsive border rounded" tabIndex={0}>
              <table className="table table-hover align-middle mb-0">
                <caption className="visually-hidden">4 persona usability benchmark</caption>
                <thead>
                  <tr>
                    <th scope="col">Persona</th>
                    <th scope="col">Mission</th>
                    <th scope="col" className="text-end">Clicks (Actual / Par)</th>
                    <th scope="col" className="text-end">Time</th>
                    <th scope="col">Causal Chain</th>
                    <th scope="col" className="text-end">Score</th>
                  </tr>
                </thead>
                <tbody>
                  {report.personas.map((p) => (
                    <tr key={p.persona}>
                      <td className="fw-semibold">{p.persona}</td>
                      <td>{p.mission}</td>
                      <td className="num text-end">{p.actualClicks} / {p.parClicks}</td>
                      <td className="num text-end">{p.estSeconds}s</td>
                      <td className="small text-body-secondary">{p.causalChain}</td>
                      <td className="num text-end fw-bold">{p.score} / 100</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="tab-pane fade" id="nielsen-pane" role="tabpanel" aria-labelledby="nielsen-tab" tabIndex={0}>
            <div className="table-responsive border rounded" tabIndex={0}>
              <table className="table table-hover align-middle mb-0">
                <caption className="visually-hidden">Nielsen 10 usability heuristics</caption>
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col">Heuristic</th>
                    <th scope="col">Observed Evidence</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {report.heuristics.map((h) => (
                    <tr key={h.id}>
                      <td className="num">{h.id}</td>
                      <td className="fw-semibold">{h.name}</td>
                      <td>{h.evidence}</td>
                      <td><span className="st-status st-tone-teal">{h.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>
    </ErpShell>
  );
}
