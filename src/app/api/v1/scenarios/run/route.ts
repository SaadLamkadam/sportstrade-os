import { NextRequest, NextResponse } from "next/server";
import { resolveWriteRole } from "@/lib/auth/session";
import { runCounterfactualScenario, type ScenarioConfig } from "@/lib/domain/scenarioEngine";
import { appendAuditEntry } from "@/lib/domain/auditObservabilityFlags";
import { buildPublicSnapshot, getTradeState } from "@/lib/store/tradeStore";
import { nowUtc } from "@/lib/domain/errors";

export async function POST(req: NextRequest) {
  const { role } = resolveWriteRole(req);
  const body = (await req.json()) as Partial<ScenarioConfig>;

  const config: ScenarioConfig = {
    name: String(body.name ?? "Custom Q4 Stress Test"),
    seed: Number(body.seed ?? 202612),
    horizonDays: Math.min(90, Math.max(7, Number(body.horizonDays ?? 30))),
    demandSurgePct: Math.min(200, Math.max(-30, Number(body.demandSurgePct ?? 25))),
    fxShockMode: body.fxShockMode ?? "USD_SPIKE_100",
    containerDelayDays: Math.min(45, Math.max(0, Number(body.containerDelayDays ?? 14))),
    botAttackRatePct: Math.min(60, Math.max(0, Number(body.botAttackRatePct ?? 12))),
    overdueB2bOrderCount: Math.min(10, Math.max(0, Number(body.overdueB2bOrderCount ?? 2))),
    returnRatePct: Math.min(35, Math.max(0, Number(body.returnRatePct ?? 8))),
  };

  const report = await runCounterfactualScenario(config);
  const s = getTradeState();
  s.metrics.requestsTotal += 1;
  appendAuditEntry(s.auditChain, role, "SCENARIO_SIMULATED", config.name, { seed: config.seed, netProtectionValueEur: report.deltas.netProtectionValueEur }, nowUtc());

  return NextResponse.json({
    ok: true,
    report,
    snapshot: buildPublicSnapshot(role),
  });
}
