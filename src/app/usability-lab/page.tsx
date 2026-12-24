"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Gauge, ShieldCheck } from "lucide-react";
import { ErpShell } from "@/components/ErpShell";
import { readTelemetry, type TelemetryMetrics } from "@/components/UsabilityTelemetry";
import type { RedTeamAuditReport } from "@/lib/domain/usabilityEngine";
import { exportRowsToCsv } from "@/components/CrudTableControls";

export default function UsabilityLabPage() {
  const [report, setReport] = useState<RedTeamAuditReport | null>(null);
  const [telemetry, setTelemetry] = useState<TelemetryMetrics | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const runAudit = async () => {
    const res = await fetch("/api/v1/usability/evaluate", { method: "POST" });
    const json = (await res.json()) as { report?: RedTeamAuditReport };
    if (json.report) {
      setReport(json.report);
      setNote(`Live Red-Team Audit complete: ${json.report.p0Passed}/${json.report.p0Total} P0 probes passed.`);
    }
    setTelemetry(readTelemetry());
  };

  useEffect(() => {
    setTelemetry(readTelemetry());
    void (async () => {
      const res = await fetch("/api/v1/usability/evaluate");
      const json = (await res.json()) as { report?: RedTeamAuditReport };
      if (json.report) setReport(json.report);
    })();
  }, []);

  return (
    <ErpShell breadcrumb="System & Red-Team Lab">
      <section className="card shadow-sm mb-3 st-band-compact" aria-label="Red-Team header">
        <div className="row g-3 align-items-center">
          <div className="col-lg-7">
            <h1 className="mb-1">Red-Team Diagnostics &amp; Benchmark Lab</h1>
            <p className="text-body-secondary mb-0">
              Live executable P0 invariant probes and honest 4-tier readiness grading.
            </p>
          </div>
          <div className="col-lg-5 d-flex flex-wrap gap-2 justify-content-lg-end">
            <button type="button" className="btn btn-primary" onClick={runAudit}>
              Get Started: Run Red-Team Audit
            </button>
            {report && (
              <button
                type="button"
                className="btn btn-outline-secondary"
                onClick={() =>
                  exportRowsToCsv(
                    "sportstrade-redteam-audit.csv",
                    ["Probe ID", "Label", "Status", "Evidence"],
                    report.p0Probes.map((p) => [p.id, p.label, p.passed ? "PASS" : "FAIL", p.evidence]),
                  )
                }
              >
                Export CSV
              </button>
            )}
          </div>
        </div>
      </section>

      {note && (
        <div className="alert alert-success mb-3" role="status">
          {note}
        </div>
      )}

      {report && (
        <div className="alert alert-warning mb-3" role="note">
          <strong>Human Study Disclosure:</strong> {report.humanStudyDisclosure}
        </div>
      )}

      <section className="row g-3 mb-3" aria-label="4-tier honest verdicts">
        {(report?.tierVerdicts ?? []).map((t, i) => (
          <div key={t.tier} className="col-sm-6 col-xl-3">
            <div className="st-kpi-card shadow-sm">
              <div>
                <div className="small text-body-secondary mb-1">{t.tier}</div>
                <div className="fs-3 fw-bold num">
                  {t.scoreOutOf10}/10 ({t.grade})
                </div>
                <div className="small text-body-secondary">{t.basis}</div>
              </div>
              <span
                className={`st-kpi-icon ${i < 2 ? "st-tone-teal" : i === 2 ? "st-tone-cobalt" : "st-tone-amber"}`}
                aria-hidden="true"
              >
                {i === 0 ? <ShieldCheck size={20} /> : i === 1 ? <CheckCircle2 size={20} /> : i === 2 ? <Gauge size={20} /> : <AlertTriangle size={20} />}
              </span>
            </div>
          </div>
        ))}
      </section>

      <section className="card shadow-sm" aria-label="Audit tables">
        <div className="card-header bg-body-tertiary pt-2 pb-0 px-3">
          <ul className="nav nav-tabs card-header-tabs" role="tablist">
            <li className="nav-item" role="presentation">
              <button className="nav-link active" id="p0-tab" data-bs-toggle="tab" data-bs-target="#p0-pane" type="button" role="tab" aria-controls="p0-pane" aria-selected="true">
                12 Live P0 Probes ({report?.p0Passed ?? 0}/{report?.p0Total ?? 12})
              </button>
            </li>
            <li className="nav-item" role="presentation">
              <button className="nav-link" id="bench-tab" data-bs-toggle="tab" data-bs-target="#bench-pane" type="button" role="tab" aria-controls="bench-pane" aria-selected="false">
                16-Capability Benchmark
              </button>
            </li>
            <li className="nav-item" role="presentation">
              <button className="nav-link" id="rum-tab" data-bs-toggle="tab" data-bs-target="#rum-pane" type="button" role="tab" aria-controls="rum-pane" aria-selected="false">
                Live Session Telemetry
              </button>
            </li>
          </ul>
        </div>
        <div className="card-body st-band-workspace tab-content">
          <div className="tab-pane fade show active" id="p0-pane" role="tabpanel" aria-labelledby="p0-tab" tabIndex={0}>
            <div className="table-responsive border rounded" tabIndex={0}>
              <table className="table table-hover align-middle mb-0">
                <caption className="visually-hidden">Live P0 adversarial probes</caption>
                <thead>
                  <tr>
                    <th scope="col">ID</th>
                    <th scope="col">Probe</th>
                    <th scope="col">Status</th>
                    <th scope="col">Runtime Evidence</th>
                  </tr>
                </thead>
                <tbody>
                  {(report?.p0Probes ?? []).map((p) => (
                    <tr key={p.id}>
                      <td className="num fw-semibold small">{p.id}</td>
                      <td className="fw-medium">{p.label}</td>
                      <td>
                        <span className={`st-status ${p.passed ? "st-tone-teal" : "st-tone-amber"}`}>
                          {p.passed ? "PASS" : "FAIL"}
                        </span>
                      </td>
                      <td className="small text-body-secondary">{p.evidence}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="tab-pane fade" id="bench-pane" role="tabpanel" aria-labelledby="bench-tab" tabIndex={0}>
            <div className="table-responsive border rounded" tabIndex={0}>
              <table className="table table-hover align-middle mb-0">
                <caption className="visually-hidden">16 capability benchmark matrix</caption>
                <thead>
                  <tr>
                    <th scope="col">Capability</th>
                    <th scope="col">Peers</th>
                    <th scope="col" className="text-end">Score</th>
                    <th scope="col">Status</th>
                    <th scope="col">Honest Gap Note</th>
                  </tr>
                </thead>
                <tbody>
                  {(report?.benchmarkCapabilities ?? []).map((c) => (
                    <tr key={c.capability}>
                      <td className="fw-semibold">{c.capability}</td>
                      <td className="small text-body-secondary">{c.benchmarkPeers}</td>
                      <td className="num text-end fw-bold">{c.scoreOutOf10}/10</td>
                      <td>
                        <span className={`st-status ${c.status === "Strong" ? "st-tone-teal" : "st-tone-amber"}`}>
                          {c.status}
                        </span>
                      </td>
                      <td className="small text-body-secondary">{c.gapNote}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="tab-pane fade" id="rum-pane" role="tabpanel" aria-labelledby="rum-tab" tabIndex={0}>
            <p className="small text-body-secondary mb-3">
              Measured from your real browser session via <code>web-vitals</code> and DOM listeners. No synthetic human SUS score is fabricated.
            </p>
            <div className="row g-3">
              <div className="col-sm-4">
                <div className="p-3 border rounded bg-body-tertiary">
                  <div className="small text-body-secondary">Recorded Clicks</div>
                  <div className="fs-4 fw-bold num">{telemetry?.clicks ?? 0}</div>
                </div>
              </div>
              <div className="col-sm-4">
                <div className="p-3 border rounded bg-body-tertiary">
                  <div className="small text-body-secondary">Pointer Travel (px)</div>
                  <div className="fs-4 fw-bold num">{telemetry?.fittsTravelPx ?? 0}</div>
                </div>
              </div>
              <div className="col-sm-4">
                <div className="p-3 border rounded bg-body-tertiary">
                  <div className="small text-body-secondary">Rage / Dead Clicks</div>
                  <div className="fs-4 fw-bold num">{telemetry?.rageClicks ?? 0} / {telemetry?.deadClicks ?? 0}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </ErpShell>
  );
}
