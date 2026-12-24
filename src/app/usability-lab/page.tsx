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
      setNote(`Automated check run complete: ${json.report.p0Passed}/${json.report.p0Total} domain probes passed.`);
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
    <ErpShell breadcrumb="System Verification Lab">
      <section className="card shadow-sm mb-3 st-band-compact" aria-label="Verification header">
        <div className="row g-3 align-items-center">
          <div className="col-lg-7">
            <h1 className="mb-1">System Invariant &amp; Verification Lab</h1>
            <p className="text-body-secondary mb-0">
              Factual pass/fail automated checks alongside explicit disclosures for unmeasured items.
            </p>
          </div>
          <div className="col-lg-5 d-flex flex-wrap gap-2 justify-content-lg-end">
            <button type="button" className="btn btn-primary" onClick={runAudit}>
              Run Automated Checks
            </button>
            {report && (
              <button
                type="button"
                className="btn btn-outline-secondary"
                onClick={() =>
                  exportRowsToCsv(
                    "sportstrade-invariant-checks.csv",
                    ["Probe ID", "Label", "Status", "Evidence"],
                    [...report.p0Probes, ...report.protocolProbes].map((p) => [p.id, p.label, p.passed ? "PASS" : "FAIL", p.evidence]),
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
          <strong>Honest Verification Scope:</strong> {report.humanStudyDisclosure}
        </div>
      )}

      <section className="row g-3 mb-3" aria-label="Verification scopes">
        {(report?.verificationScopes ?? []).map((t, i) => (
          <div key={t.scope} className="col-sm-6 col-xl-3">
            <div className="st-kpi-card shadow-sm">
              <div>
                <div className="small text-body-secondary mb-1">{t.scope}</div>
                <div className="fs-4 fw-bold num">{t.status}</div>
                <div className="small text-body-secondary">{t.basis}</div>
              </div>
              <span
                className={`st-kpi-icon ${t.tone === "teal" ? "st-tone-teal" : t.tone === "cobalt" ? "st-tone-cobalt" : "st-tone-amber"}`}
                aria-hidden="true"
              >
                {i === 0 ? <ShieldCheck size={20} /> : i === 1 ? <CheckCircle2 size={20} /> : i === 2 ? <Gauge size={20} /> : <AlertTriangle size={20} />}
              </span>
            </div>
          </div>
        ))}
      </section>

      <section className="card shadow-sm" aria-label="Verification tables">
        <div className="card-header bg-body-tertiary pt-2 pb-0 px-3">
          <ul className="nav nav-tabs card-header-tabs" role="tablist">
            <li className="nav-item" role="presentation">
              <button className="nav-link active" id="p0-tab" data-bs-toggle="tab" data-bs-target="#p0-pane" type="button" role="tab" aria-controls="p0-pane" aria-selected="true">
                Automated Probes ({report?.totalProbesPassed ?? 0}/{report?.totalProbes ?? 18})
              </button>
            </li>
            <li className="nav-item" role="presentation">
              <button className="nav-link" id="unmeasured-tab" data-bs-toggle="tab" data-bs-target="#unmeasured-pane" type="button" role="tab" aria-controls="unmeasured-pane" aria-selected="false">
                Unmeasured &amp; Out of Scope
              </button>
            </li>
            <li className="nav-item" role="presentation">
              <button className="nav-link" id="rum-tab" data-bs-toggle="tab" data-bs-target="#rum-pane" type="button" role="tab" aria-controls="rum-pane" aria-selected="false">
                Local Session Counters
              </button>
            </li>
          </ul>
        </div>
        <div className="card-body st-band-workspace tab-content">
          <div className="tab-pane fade show active" id="p0-pane" role="tabpanel" aria-labelledby="p0-tab" tabIndex={0}>
            <div className="table-responsive border rounded" tabIndex={0}>
              <table className="table table-hover align-middle mb-0">
                <caption className="visually-hidden">Automated invariant and protocol probes</caption>
                <thead>
                  <tr>
                    <th scope="col">ID</th>
                    <th scope="col">Check</th>
                    <th scope="col">Result</th>
                    <th scope="col">Observed Output</th>
                  </tr>
                </thead>
                <tbody>
                  {[...(report?.p0Probes ?? []), ...(report?.protocolProbes ?? [])].map((p) => (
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

          <div className="tab-pane fade" id="unmeasured-pane" role="tabpanel" aria-labelledby="unmeasured-tab" tabIndex={0}>
            <div className="table-responsive border rounded" tabIndex={0}>
              <table className="table table-hover align-middle mb-0">
                <caption className="visually-hidden">Unmeasured and out-of-scope verification items</caption>
                <thead>
                  <tr>
                    <th scope="col">Item</th>
                    <th scope="col">Status</th>
                    <th scope="col">Honest Boundary Note</th>
                  </tr>
                </thead>
                <tbody>
                  {(report?.unmeasuredItems ?? []).map((u) => (
                    <tr key={u.item}>
                      <td className="fw-semibold">{u.item}</td>
                      <td><span className="st-status st-tone-amber">{u.status}</span></td>
                      <td className="small text-body-secondary">{u.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="tab-pane fade" id="rum-pane" role="tabpanel" aria-labelledby="rum-tab" tabIndex={0}>
            <p className="small text-body-secondary mb-3">
              Local browser interaction counters only. These do not substitute for a moderated human SUS study.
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
