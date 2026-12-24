import { Engine } from "json-rules-engine";
import { Money } from "./money";

export type ShopChannelType = "B2C_WEB" | "CLUB_MICROSHOP" | "OUTLET_POS" | "B2B_PORTAL";

export interface PolicyEvaluationInput {
  channel: ShopChannelType;
  unitMsrpEur: string;
  unitLandedCostEur: string;
  quantity: number;
  shopDiscountPct: number;
  vatRatePct: number;
  distinctSizes: number;
  riskSignal: "standard" | "bot" | "overdue_b2b";
  overdue60dPlusEur: number;
  guardrailsEnabled: boolean;
}

export interface PolicyEvaluationResult {
  decision: "ALLOW" | "HOLD_REVIEW" | "REJECT";
  unitPriceExVatEur: string;
  subtotalExVatEur: string;
  vatEur: string;
  totalIncVatEur: string;
  realizedMarginEur: string;
  pocketMarginPct: number;
  firedRules: string[];
}

export async function evaluateShopOrderPolicy(
  input: PolicyEvaluationInput,
): Promise<PolicyEvaluationResult> {
  const msrp = Money.parse(input.unitMsrpEur);
  const cost = Money.parse(input.unitLandedCostEur);
  const discountFactor = Math.max(0, Math.min(0.8, input.shopDiscountPct / 100));
  const unitPrice = msrp.mulRate(1 - discountFactor);
  const subtotal = unitPrice.mulInt(input.quantity);
  const vat = subtotal.mulRate(input.vatRatePct / 100);
  const total = subtotal.add(vat);
  const cogs = cost.mulInt(input.quantity);
  const marginEur = subtotal.sub(cogs);
  const pocketMarginPct =
    subtotal.toNumber() > 0
      ? Math.round((marginEur.toNumber() / subtotal.toNumber()) * 10000) / 100
      : 0;

  const firedRules: string[] = [];
  let decision: PolicyEvaluationResult["decision"] = "ALLOW";

  if (input.guardrailsEnabled) {
    const engine = new Engine();

    engine.addRule({
      conditions: {
        any: [
          { fact: "distinctSizes", operator: "greaterThanInclusive", value: 4 },
          { fact: "riskSignal", operator: "equal", value: "bot" },
        ],
      },
      event: { type: "b2c-size-sweep-fraud" },
      priority: 10,
    });

    engine.addRule({
      conditions: {
        any: [
          { fact: "overdue60dPlusEur", operator: "greaterThan", value: 0 },
          { fact: "riskSignal", operator: "equal", value: "overdue_b2b" },
        ],
      },
      event: { type: "b2b-overdue-credit-hold" },
      priority: 9,
    });

    engine.addRule({
      conditions: {
        all: [{ fact: "pocketMarginPct", operator: "lessThan", value: 18 }],
      },
      event: { type: "margin-hard-floor-reject" },
      priority: 12,
    });

    engine.addRule({
      conditions: {
        all: [
          { fact: "pocketMarginPct", operator: "greaterThanInclusive", value: 18 },
          { fact: "pocketMarginPct", operator: "lessThan", value: 28 },
          { fact: "channel", operator: "equal", value: "B2B_PORTAL" },
        ],
      },
      event: { type: "b2b-margin-approval-hold" },
      priority: 8,
    });

    const { events } = await engine.run({
      channel: input.channel,
      distinctSizes: input.distinctSizes,
      riskSignal: input.riskSignal,
      overdue60dPlusEur: input.overdue60dPlusEur,
      pocketMarginPct,
    });

    for (const evt of events) {
      firedRules.push(evt.type);
      if (evt.type === "margin-hard-floor-reject") {
        decision = "REJECT";
      } else if (decision !== "REJECT") {
        decision = "HOLD_REVIEW";
      }
    }
  }

  return {
    decision,
    unitPriceExVatEur: unitPrice.toFixed(2),
    subtotalExVatEur: subtotal.toFixed(2),
    vatEur: vat.toFixed(2),
    totalIncVatEur: total.toFixed(2),
    realizedMarginEur: marginEur.toFixed(2),
    pocketMarginPct,
    firedRules,
  };
}
