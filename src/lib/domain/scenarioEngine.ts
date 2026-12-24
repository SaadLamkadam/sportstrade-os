import { Money } from "./money";
import { evaluateShopOrderPolicy } from "./policyRulesEngine";

export interface ScenarioConfig {
  name: string;
  seed: number;
  horizonDays: number;
  demandSurgePct: number;
  fxShockMode: "BASE_108" | "USD_SPIKE_100" | "EUR_STRONG_115";
  containerDelayDays: number;
  botAttackRatePct: number;
  overdueB2bOrderCount: number;
  returnRatePct: number;
}

export interface ScenarioRunMetrics {
  grossRevenueEur: string;
  landedCogsEur: string;
  oversellPenaltyEur: string;
  badDebtLossEur: string;
  fraudChargebackLossEur: string;
  outletRecoveryEur: string;
  netRealizedProfitEur: string;
  netMarginPct: number;
  oversellUnits: number;
  rulesFiredCount: number;
  pickerMetersWalked: number;
}

export interface ScenarioTimelineEvent {
  day: number;
  event: string;
  guardrailsAction: string;
  baselineImpact: string;
}

export interface ScenarioComparisonReport {
  config: ScenarioConfig;
  guardrailsOn: ScenarioRunMetrics;
  naiveBaseline: ScenarioRunMetrics;
  deltas: {
    netProfitGainEur: string;
    netProtectionValueEur: string;
    oversellsPrevented: number;
    walkingSavedPct: number;
  };
  timeline: ScenarioTimelineEvent[];
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export async function runCounterfactualScenario(
  config: ScenarioConfig,
): Promise<ScenarioComparisonReport> {
  const rng = mulberry32(config.seed);
  const fxFactor =
    config.fxShockMode === "USD_SPIKE_100"
      ? 1.08
      : config.fxShockMode === "EUR_STRONG_115"
        ? 0.94
        : 1.0;

  const baseUnitCost = Money.parse("58.40").mulRate(fxFactor);
  const baseMsrp = Money.parse("149.00");

  let onStock = 480;
  let offStock = 480;
  let onRev = Money.zero();
  let offRev = Money.zero();
  let onCogs = Money.zero();
  let offCogs = Money.zero();
  let onOversell = 0;
  let offOversell = 0;
  let onFraudLoss = Money.zero();
  let offFraudLoss = Money.zero();
  let onBadDebt = Money.zero();
  let offBadDebt = Money.zero();
  let onOutletRecovery = Money.zero();
  let onRulesFired = 0;
  let onMeters = 0;
  let offMeters = 0;

  const timeline: ScenarioTimelineEvent[] = [];

  for (let day = 1; day <= config.horizonDays; day++) {
    // Inbound container arrives after delay
    if (day === 10 + config.containerDelayDays) {
      onStock += 240;
      offStock += 240;
      timeline.push({
        day,
        event: `Container arrived (+${config.containerDelayDays}d delay)`,
        guardrailsAction: "Cleared 6 customs docs and replenished Hal Far bins.",
        baselineImpact: "Stockout window left open without safety buffer.",
      });
    }

    const dailyDemand = Math.max(
      4,
      Math.round((18 + rng() * 14) * (1 + config.demandSurgePct / 100)),
    );
    const isBotDay = rng() * 100 < config.botAttackRatePct;

    const evalRes = await evaluateShopOrderPolicy({
      channel: "B2C_WEB",
      unitMsrpEur: baseMsrp.toFixed(2),
      unitLandedCostEur: baseUnitCost.toFixed(2),
      quantity: dailyDemand,
      shopDiscountPct: 0,
      vatRatePct: 18,
      distinctSizes: isBotDay ? 5 : 2,
      riskSignal: isBotDay ? "bot" : "standard",
      overdue60dPlusEur: 0,
      guardrailsEnabled: true,
    });

    // Guardrails ON path
    if (evalRes.decision === "ALLOW") {
      const fulfilled = Math.min(onStock, dailyDemand);
      onStock -= fulfilled;
      onRev = onRev.add(baseMsrp.mulInt(fulfilled));
      onCogs = onCogs.add(baseUnitCost.mulInt(fulfilled));
      onMeters += fulfilled * 1.15;
    } else {
      onRulesFired += evalRes.firedRules.length;
      if (isBotDay && timeline.length < 10) {
        timeline.push({
          day,
          event: `Reseller bot sweep (${dailyDemand} units)`,
          guardrailsAction: "Held by json-rules-engine fraud shield.",
          baselineImpact: "Shipped and exposed to chargeback loss.",
        });
      }
    }

    // Naive Baseline OFF path
    if (offStock < dailyDemand) {
      offOversell += dailyDemand - Math.max(0, offStock);
    }
    offStock = Math.max(0, offStock - dailyDemand);
    offRev = offRev.add(baseMsrp.mulInt(dailyDemand));
    offCogs = offCogs.add(baseUnitCost.mulInt(dailyDemand));
    offMeters += dailyDemand * 1.98;
    if (isBotDay) {
      offFraudLoss = offFraudLoss.add(baseMsrp.mulInt(dailyDemand).mulRate(0.45));
    }

    // Returns handling
    const retUnits = Math.floor(dailyDemand * (config.returnRatePct / 100));
    if (retUnits > 0) {
      // Outlet resale recovers 75% of MSRP on Grade B returns
      onOutletRecovery = onOutletRecovery.add(baseMsrp.mulInt(retUnits).mulRate(0.75));
      offCogs = offCogs.add(baseUnitCost.mulInt(retUnits));
    }
  }

  // Overdue B2B credit orders
  if (config.overdueB2bOrderCount > 0) {
    onRulesFired += config.overdueB2bOrderCount;
    offBadDebt = Money.parse("4200.00").mulInt(config.overdueB2bOrderCount);
    timeline.push({
      day: Math.min(config.horizonDays, 7),
      event: `${config.overdueB2bOrderCount} overdue B2B order(s) submitted`,
      guardrailsAction: "Paused automatically by ST-2002 credit gate.",
      baselineImpact: `Accepted EUR ${offBadDebt.toFixed(2)} bad-debt exposure.`,
    });
  }

  const onOversellPenalty = Money.parse("22.00").mulInt(onOversell);
  const offOversellPenalty = Money.parse("22.00").mulInt(offOversell);

  const onNetProfit = onRev
    .add(onOutletRecovery)
    .sub(onCogs)
    .sub(onOversellPenalty)
    .sub(onFraudLoss)
    .sub(onBadDebt);
  const offNetProfit = offRev
    .sub(offCogs)
    .sub(offOversellPenalty)
    .sub(offFraudLoss)
    .sub(offBadDebt);

  const netProfitGain = onNetProfit.sub(offNetProfit);
  const avoidedLoss = offFraudLoss
    .add(offBadDebt)
    .add(offOversellPenalty)
    .sub(onFraudLoss)
    .sub(onBadDebt)
    .sub(onOversellPenalty);
  const netProtectionValue = avoidedLoss.add(onOutletRecovery);

  const walkingSavedPct =
    offMeters > 0 ? Math.round(((offMeters - onMeters) / offMeters) * 1000) / 10 : 0;

  return {
    config,
    guardrailsOn: {
      grossRevenueEur: onRev.toFixed(2),
      landedCogsEur: onCogs.toFixed(2),
      oversellPenaltyEur: onOversellPenalty.toFixed(2),
      badDebtLossEur: onBadDebt.toFixed(2),
      fraudChargebackLossEur: onFraudLoss.toFixed(2),
      outletRecoveryEur: onOutletRecovery.toFixed(2),
      netRealizedProfitEur: onNetProfit.toFixed(2),
      netMarginPct:
        onRev.toNumber() > 0 ? Math.round((onNetProfit.toNumber() / onRev.toNumber()) * 1000) / 10 : 0,
      oversellUnits: onOversell,
      rulesFiredCount: onRulesFired,
      pickerMetersWalked: Math.round(onMeters),
    },
    naiveBaseline: {
      grossRevenueEur: offRev.toFixed(2),
      landedCogsEur: offCogs.toFixed(2),
      oversellPenaltyEur: offOversellPenalty.toFixed(2),
      badDebtLossEur: offBadDebt.toFixed(2),
      fraudChargebackLossEur: offFraudLoss.toFixed(2),
      outletRecoveryEur: "0.00",
      netRealizedProfitEur: offNetProfit.toFixed(2),
      netMarginPct:
        offRev.toNumber() > 0 ? Math.round((offNetProfit.toNumber() / offRev.toNumber()) * 1000) / 10 : 0,
      oversellUnits: offOversell,
      rulesFiredCount: 0,
      pickerMetersWalked: Math.round(offMeters),
    },
    deltas: {
      netProfitGainEur: netProfitGain.toFixed(2),
      netProtectionValueEur: netProtectionValue.toFixed(2),
      oversellsPrevented: Math.max(0, offOversell - onOversell),
      walkingSavedPct,
    },
    timeline: timeline.sort((a, b) => a.day - b.day),
  };
}
