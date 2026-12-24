"use client";

import { useState } from "react";
import { AlertTriangle, FlaskConical, ShieldCheck, TrendingUp } from "lucide-react";
import { ErpShell } from "@/components/ErpShell";
import { useTrade } from "@/components/TradeProvider";
import { exportRowsToCsv } from "@/components/CrudTableControls";
import type { ScenarioComparisonReport } from "@/lib/domain/scenarioEngine";

const PRESETS = [
  {
    id: "q4-stress",
    name: "Full Q4 Omnichannel Stress",
    demandSurgePct: 30,
    fxShockMode: "USD_SPIKE_100" as const,
    containerDelayDays: 14,
    botAttackRatePct: 15,
    overdueB2bOrderCount: 2,
    returnRatePct: 10,
    seed: 202612,
  },
  {
    id: "bot-flash",
    name: "Marathon Flash Sale + Bot Wave",
    demandSurgePct: 55,
    fxShockMode: "BASE_108" as const,
    containerDelayDays: 4,
    botAttackRatePct: 30,
    overdueB2bOrderCount: 0,
    returnRatePct: 6,
    seed: 881204,
  },
  {
    id: "fx-credit",
    name: "Red Sea Delay + Credit Crunch",
    demandSurgePct: 10,
    fxShockMode: "USD_SPIKE_100" as const,
    containerDelayDays: 21,
    botAttackRatePct: 5,
    overdueB2bOrderCount: 4,
    returnRatePct: 12,
    seed: 441902,
  },
];

export default function ScenariosPage() {
  const { loading, callApi } = useTrade();
  const [config, setConfig] = useState(PRESETS[0]);
  const [report, setReport] = useState<ScenarioComparisonReport | null>(null);

  const runScenario = async () => {
    const res = await callApi(`Run scenario: ${config.name}`, "/api/v1/scenarios/run", {
      method: "POST",
      body: { ...config, horizonDays: 30 },
    });
    if (res.report) {
      setReport(res.report as ScenarioComparisonReport);
    }
  };

  return (
    <ErpShell breadcrumb="Scenario Builder">
      <section className="card shadow-sm mb-3 st-band-compact" aria-label="Scenario header">
        <div className="row g-3 align-items-center">
          <div className="col-lg-7">
            <h1 className="mb-1">Scenario Builder &amp; Reporter</h1>
            <p className="text-body-secondary mb-0">
              Stress-test supply delays, FX spikes, bots, and returns with guardrails ON versus OFF.
            </p>
          </div>
          <div className="col-lg-5 d-flex flex-wrap gap-2 justify-content-lg-end">
            <button type="button" className="btn btn-primary" disabled={loading} onClick={runScenario}>
              Get Started: Run Scenario
            </button>
            {report && (
              <button
                type="button"
                className="btn btn-outline-secondary"
                onClick={() =>
                  exportRowsToCsv(
                    "sportstrade-scenario-report.csv",
                    ["Metric", "Naive Baseline (OFF)", "SportsTrade OS (ON)"],
                    [
                      ["Gross Revenue EUR", report.naiveBaseline.grossRevenueEur, report.guardrailsOn.grossRevenueEur],
                      ["Oversell Penalty EUR", report.naiveBaseline.oversellPenaltyEur, report.guardrailsOn.oversellPenaltyEur],
                      ["Bad Debt Loss EUR", report.naiveBaseline.badDebtLossEur, report.guardrailsOn.badDebtLossEur],
                      ["Fraud Loss EUR", report.naiveBaseline.fraudChargebackLossEur, report.guardrailsOn.fraudChargebackLossEur],
                      ["Outlet Recovery EUR", report.naiveBaseline.outletRecoveryEur, report.guardrailsOn.outletRecoveryEur],
                      ["Net Profit EUR", report.naiveBaseline.netRealizedProfitEur, report.guardrailsOn.netRealizedProfitEur],
                    ],
                  )
                }
              >
                Export Report CSV
              </button>
            )}
          </div>
        </div>
      </section>

      <section className="row g-3 mb-3" aria-label="Scenario delta metrics">
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Net Protection Value</div>
              <div className="fs-3 fw-bold num">EUR {report?.deltas.netProtectionValueEur ?? "0.00"}</div>
              <div className="small text-body-secondary">Avoided loss + recovery.</div>
            </div>
            <span className="st-kpi-icon st-tone-teal" aria-hidden="true"><ShieldCheck size={20} /></span>
          </div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Net Profit Gain</div>
              <div className="fs-3 fw-bold num">EUR {report?.deltas.netProfitGainEur ?? "0.00"}</div>
              <div className="small text-body-secondary">vs naive spreadsheet.</div>
            </div>
            <span className="st-kpi-icon st-tone-cobalt" aria-hidden="true"><TrendingUp size={20} /></span>
          </div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Oversells Prevented</div>
              <div className="fs-3 fw-bold num">{report?.deltas.oversellsPrevented ?? 0}</div>
              <div className="small text-body-secondary">Zero negative stock.</div>
            </div>
            <span className="st-kpi-icon st-tone-amber" aria-hidden="true"><AlertTriangle size={20} /></span>
          </div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Walking Saved</div>
              <div className="fs-3 fw-bold num">{report?.deltas.walkingSavedPct ?? 0}%</div>
              <div className="small text-body-secondary">Serpentine pick wave.</div>
            </div>
            <span className="st-kpi-icon st-tone-teal" aria-hidden="true"><FlaskConical size={20} /></span>
          </div>
        </div>
      </section>

      <div className="row g-3">
        <div className="col-lg-4">
          <div className="card shadow-sm st-band-workspace">
            <h2 className="mb-3">Scenario Controls</h2>
            <div className="mb-3">
              <label htmlFor="sc-preset" className="form-label small fw-semibold">Preset Template</label>
              <select
                id="sc-preset"
                className="form-select"
                value={config.id}
                onChange={(e) => {
                  const found = PRESETS.find((p) => p.id === e.target.value);
                  if (found) setConfig(found);
                }}
              >
                {PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div className="mb-3">
              <label htmlFor="sc-demand" className="form-label small fw-semibold">Demand Surge %</label>
              <input id="sc-demand" type="number" className="form-control num" value={config.demandSurgePct} onChange={(e) => setConfig({ ...config, demandSurgePct: Number(e.target.value) })} />
            </div>
            <div className="mb-3">
              <label htmlFor="sc-fx" className="form-label small fw-semibold">FX Shock</label>
              <select id="sc-fx" className="form-select" value={config.fxShockMode} onChange={(e) => setConfig({ ...config, fxShockMode: e.target.value as typeof config.fxShockMode })}>
                <option value="BASE_108">Normal EUR/USD (1.08)</option>
                <option value="USD_SPIKE_100">Stronger USD (+8% cost)</option>
                <option value="EUR_STRONG_115">Stronger EUR (-6% cost)</option>
              </select>
            </div>
            <div className="row g-2 mb-3">
              <div className="col-6">
                <label htmlFor="sc-delay" className="form-label small fw-semibold">Delay Days</label>
                <input id="sc-delay" type="number" className="form-control num" value={config.containerDelayDays} onChange={(e) => setConfig({ ...config, containerDelayDays: Number(e.target.value) })} />
              </div>
              <div className="col-6">
                <label htmlFor="sc-bot" className="form-label small fw-semibold">Bot Rate %</label>
                <input id="sc-bot" type="number" className="form-control num" value={config.botAttackRatePct} onChange={(e) => setConfig({ ...config, botAttackRatePct: Number(e.target.value) })} />
              </div>
            </div>
            <div className="row g-2">
              <div className="col-6">
                <label htmlFor="sc-b2b" className="form-label small fw-semibold">Overdue B2B</label>
                <input id="sc-b2b" type="number" className="form-control num" value={config.overdueB2bOrderCount} onChange={(e) => setConfig({ ...config, overdueB2bOrderCount: Number(e.target.value) })} />
              </div>
              <div className="col-6">
                <label htmlFor="sc-ret" className="form-label small fw-semibold">Returns %</label>
                <input id="sc-ret" type="number" className="form-control num" value={config.returnRatePct} onChange={(e) => setConfig({ ...config, returnRatePct: Number(e.target.value) })} />
              </div>
            </div>
          </div>
        </div>

        <div className="col-lg-8">
          <div className="card shadow-sm st-band-workspace h-100">
            <h2 className="mb-1">Counterfactual P&amp;L Report (30 Days)</h2>
            <p className="small text-body-secondary mb-3">
              {report ? `Executed seed #${report.config.seed} with json-rules-engine policy checks.` : "Click Run Scenario to compare Guardrails ON versus Naive Baseline OFF."}
            </p>

            {report && (
              <div className="table-responsive border rounded mb-3" tabIndex={0}>
                <table className="table table-hover align-middle mb-0">
                  <caption className="visually-hidden">Scenario comparison metrics</caption>
                  <thead>
                    <tr>
                      <th scope="col">Financial / Ops Metric</th>
                      <th scope="col" className="text-end">Naive Baseline (OFF)</th>
                      <th scope="col" className="text-end">SportsTrade OS (ON)</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr><td>Gross Revenue</td><td className="num text-end">EUR {report.naiveBaseline.grossRevenueEur}</td><td className="num text-end fw-semibold">EUR {report.guardrailsOn.grossRevenueEur}</td></tr>
                    <tr><td>Oversell Penalties</td><td className="num text-end">EUR {report.naiveBaseline.oversellPenaltyEur}</td><td className="num text-end">EUR {report.guardrailsOn.oversellPenaltyEur}</td></tr>
                    <tr><td>Bad Debt Exposure</td><td className="num text-end">EUR {report.naiveBaseline.badDebtLossEur}</td><td className="num text-end">EUR {report.guardrailsOn.badDebtLossEur}</td></tr>
                    <tr><td>Fraud Chargeback Loss</td><td className="num text-end">EUR {report.naiveBaseline.fraudChargebackLossEur}</td><td className="num text-end">EUR {report.guardrailsOn.fraudChargebackLossEur}</td></tr>
                    <tr><td>Outlet Grade B Recovery</td><td className="num text-end">EUR {report.naiveBaseline.outletRecoveryEur}</td><td className="num text-end">EUR {report.guardrailsOn.outletRecoveryEur}</td></tr>
                    <tr><td>Grade B Refurbishment Cost</td><td className="num text-end">EUR {report.naiveBaseline.refurbCostEur}</td><td className="num text-end">EUR {report.guardrailsOn.refurbCostEur}</td></tr>
                    <tr><td>Forfeited Hold Margin (Opp. Cost)</td><td className="num text-end">EUR {report.naiveBaseline.forfeitedGrossMarginEur}</td><td className="num text-end">EUR {report.guardrailsOn.forfeitedGrossMarginEur}</td></tr>
                    <tr className="table-light"><td className="fw-bold">Net Realized Profit</td><td className="num text-end fw-bold">EUR {report.naiveBaseline.netRealizedProfitEur}</td><td className="num text-end fw-bold">EUR {report.guardrailsOn.netRealizedProfitEur}</td></tr>
                  </tbody>
                </table>
              </div>
            )}

            {report?.redTeamProbes && (
              <div className="border rounded p-3 bg-body-tertiary">
                <div className="small fw-semibold mb-2">Scenario Red-Team Probes</div>
                <div className="d-flex flex-wrap gap-2">
                  <span className="st-status st-tone-teal">Overstock 9999 Blocked: {report.redTeamProbes.overstock9999AttackBlocked ? "PASS" : "FAIL"}</span>
                  <span className="st-status st-tone-teal">Bad Qty Rejected: {report.redTeamProbes.negativeOrFractionalRejected ? "PASS" : "FAIL"}</span>
                  <span className="st-status st-tone-teal">4-Bucket Conserved: {report.redTeamProbes.ledgerFourBucketConserved ? "PASS" : "FAIL"}</span>
                  <span className="st-status st-tone-teal">Exact Decimal P&amp;L: {report.redTeamProbes.exactDecimalPnlConserved ? "PASS" : "FAIL"}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </ErpShell>
  );
}
