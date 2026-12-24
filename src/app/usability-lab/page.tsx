"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, ClipboardCheck, Gauge, ShieldCheck } from "lucide-react";
import { ErpShell } from "@/components/ErpShell";
import { readTelemetry, type TelemetryMetrics } from "@/components/UsabilityTelemetry";
import type { RedTeamAuditReport } from "@/lib/domain/usabilityEngine";
import { exportRowsToCsv } from "@/components/CrudTableControls";
import { PageHeaderCard } from "@/components/FormControls";

const SUS_QUESTIONS = [
  "I think that I would like to use this system frequently.",
  "I found the system unnecessarily complex.",
  "I thought the system was easy to use.",
  "I think that I would need the support of a technical person to be able to use this system.",
  "I found the various functions in this system were well integrated.",
  "I thought there was too much inconsistency in this system.",
  "I would imagine that most people would learn to use this system very quickly.",
  "I found the system very cumbersome to use.",
  "I felt very confident using the system.",
  "I needed to learn a lot of things before I could get going with this system.",
];

export default function UsabilityLabPage() {
  const [report, setReport] = useState<RedTeamAuditReport | null>(null);
  const [telemetry, setTelemetry] = useState<TelemetryMetrics | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [susResponses, setSusResponses] = useState<number[]>(Array(10).fill(0));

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

  const allSusAnswered = susResponses.every((v) => v >= 1 && v <= 5);
  const computedSus = allSusAnswered
    ? susResponses.reduce((sum, val, idx) => sum + (idx % 2 === 0 ? val - 1 : 5 - val), 0) * 2.5
    : null;

  return (
    <ErpShell breadcrumb="Verification Lab">
      <PageHeaderCard
        title="System invariant and verification lab"
        description="Factual pass/fail automated checks alongside explicit disclosures for unmeasured human studies."
        primaryAction={
          <button type="button" className="btn btn-primary" onClick={runAudit}>
            Run automated checks
          </button>
        }
        secondaryActions={
          report ? (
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
          ) : undefined
        }
      />

      {note && (
        <div className="alert alert-success mb-3" role="status">
          {note}
        </div>
      )}

      {report && (
        <div className="alert alert-warning mb-3" role="note">
          <strong>Honest verification scope:</strong> {report.humanStudyDisclosure}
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
                Automated probes ({report?.totalProbesPassed ?? 0}/{report?.totalProbes ?? 18})
              </button>
            </li>
            <li className="nav-item" role="presentation">
              <button className="nav-link" id="unmeasured-tab" data-bs-toggle="tab" data-bs-target="#unmeasured-pane" type="button" role="tab" aria-controls="unmeasured-pane" aria-selected="false">
                Unmeasured and out of scope
              </button>
            </li>
            <li className="nav-item" role="presentation">
              <button className="nav-link" id="sus-tab" data-bs-toggle="tab" data-bs-target="#sus-pane" type="button" role="tab" aria-controls="sus-pane" aria-selected="false">
                Human SUS worksheet
              </button>
            </li>
            <li className="nav-item" role="presentation">
              <button className="nav-link" id="rum-tab" data-bs-toggle="tab" data-bs-target="#rum-pane" type="button" role="tab" aria-controls="rum-pane" aria-selected="false">
                Local session counters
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
                    <th scope="col">Observed output</th>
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
                    <th scope="col">Boundary note</th>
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

          <div className="tab-pane fade" id="sus-pane" role="tabpanel" aria-labelledby="sus-tab" tabIndex={0}>
            <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
              <div>
                <h2 className="h5 mb-1 d-flex align-items-center gap-2">
                  <ClipboardCheck size={18} aria-hidden="true" />
                  <span>Brooke (1996) 10-item SUS evaluator worksheet</span>
                </h2>
                <p className="small text-body-secondary mb-0">
                  No fabricated human SUS score is stored. External participants (recommended n &gt;= 5) can complete and export this worksheet.
                </p>
              </div>
              <div className="st-status st-tone-amber">
                {computedSus !== null ? `Single-session raw: ${computedSus.toFixed(1)} (unverified)` : "NOT MEASURED (0 responses)"}
              </div>
            </div>

            <div className="table-responsive border rounded mb-3" tabIndex={0}>
              <table className="table table-hover align-middle mb-0">
                <caption className="visually-hidden">System Usability Scale 10-item questionnaire</caption>
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col">Statement</th>
                    <th scope="col" className="text-end">Rating (1-5)</th>
                  </tr>
                </thead>
                <tbody>
                  {SUS_QUESTIONS.map((q, idx) => (
                    <tr key={q}>
                      <td className="num fw-semibold">{idx + 1}</td>
                      <td className="small">{q}</td>
                      <td className="text-end" style={{ minWidth: "150px" }}>
                        <label htmlFor={`sus-q-${idx}`} className="visually-hidden">
                          Rating for question {idx + 1}
                        </label>
                        <select
                          id={`sus-q-${idx}`}
                          className="form-select"
                          value={susResponses[idx]}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setSusResponses((prev) => prev.map((x, i) => (i === idx ? val : x)));
                          }}
                        >
                          <option value={0}>Not answered</option>
                          <option value={1}>1 - Strongly disagree</option>
                          <option value={2}>2 - Disagree</option>
                          <option value={3}>3 - Neutral</option>
                          <option value={4}>4 - Agree</option>
                          <option value={5}>5 - Strongly agree</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <button
              type="button"
              className="btn btn-outline-secondary"
              disabled={!allSusAnswered}
              onClick={() =>
                exportRowsToCsv(
                  "sportstrade-sus-single-session.csv",
                  ["Question", "Statement", "Response (1-5)"],
                  SUS_QUESTIONS.map((q, idx) => [idx + 1, q, susResponses[idx]]),
                )
              }
            >
              Export worksheet CSV
            </button>
          </div>

          <div className="tab-pane fade" id="rum-pane" role="tabpanel" aria-labelledby="rum-tab" tabIndex={0}>
            <p className="small text-body-secondary mb-3">
              Local browser interaction counters only. These do not substitute for a moderated human SUS study.
            </p>
            <div className="row g-3">
              <div className="col-sm-4">
                <div className="p-3 border rounded bg-body-tertiary">
                  <div className="small text-body-secondary">Recorded clicks</div>
                  <div className="fs-4 fw-bold num">{telemetry?.clicks ?? 0}</div>
                </div>
              </div>
              <div className="col-sm-4">
                <div className="p-3 border rounded bg-body-tertiary">
                  <div className="small text-body-secondary">Pointer travel (px)</div>
                  <div className="fs-4 fw-bold num">{telemetry?.fittsTravelPx ?? 0}</div>
                </div>
              </div>
              <div className="col-sm-4">
                <div className="p-3 border rounded bg-body-tertiary">
                  <div className="small text-body-secondary">Rage / dead clicks</div>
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
