import { Engine } from "json-rules-engine";
import { computePriceWaterfall } from "./b2bCreditPricing";
import { assertPositiveIntQuantity } from "./errors";
import { Money } from "./money";

export type ShopChannelType = "B2C_WEB" | "CLUB_MICROSHOP" | "OUTLET_POS" | "B2B_PORTAL";

export interface PolicyLineInput {
  sku?: string;
  unitMsrpEur: string;
  wholesaleListEur?: string;
  unitLandedCostEur: string;
  quantity: number;
}

export interface PolicyEvaluationInput {
  channel: ShopChannelType;
  unitMsrpEur: string;
  wholesaleListEur?: string;
  unitLandedCostEur: string;
  quantity: number;
  shopDiscountPct: number;
  vatRatePct: number;
  distinctSizes: number;
  riskSignal: "standard" | "bot" | "overdue_b2b";
  overdue60dPlusEur: number;
  guardrailsEnabled: boolean;
  lines?: PolicyLineInput[];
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
  const evalLines: PolicyLineInput[] =
    input.lines && input.lines.length > 0
      ? input.lines
      : [
          {
            unitMsrpEur: input.unitMsrpEur,
            wholesaleListEur: input.wholesaleListEur,
            unitLandedCostEur: input.unitLandedCostEur,
            quantity: input.quantity,
          },
        ];

  let subtotal = Money.zero();
  let cogs = Money.zero();
  let firstUnitPrice = Money.zero();

  for (let i = 0; i < evalLines.length; i++) {
    const line = evalLines[i];
    const qty = assertPositiveIntQuantity(line.quantity, `lines[${i}].quantity`);
    const msrp = Money.parse(line.unitMsrpEur);
    const cost = Money.parse(line.unitLandedCostEur);

    let unitPrice: Money;
    if (input.channel === "B2B_PORTAL") {
      const wholesaleList =
        line.wholesaleListEur ?? msrp.mulRate("0.6443").toFixed2();
      const wf = computePriceWaterfall({
        msrpExVatEur: msrp.toFixed2(),
        wholesaleListEur: wholesaleList,
        unitLandedCostEur: cost.toFixed2(),
        volumeDiscountRate: (Math.max(0, Math.min(60, input.shopDiscountPct)) / 100).toFixed(4),
        earlySettlementRebateRate: "0.02",
        coopMarketingAllowanceRate: "0.03",
        freightSubsidyEur: "2.50",
      });
      unitPrice = Money.parse(wf.pocketPriceEur);
    } else {
      const discountFactor = Math.max(0, Math.min(0.8, input.shopDiscountPct / 100));
      unitPrice = msrp.mulRate(1 - discountFactor);
    }

    if (i === 0) firstUnitPrice = unitPrice;
    subtotal = subtotal.add(unitPrice.mulInt(qty));
    cogs = cogs.add(cost.mulInt(qty));
  }

  const vat = subtotal.mulRate(input.vatRatePct / 100);
  const total = subtotal.add(vat);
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
    unitPriceExVatEur: firstUnitPrice.toFixed(2),
    subtotalExVatEur: subtotal.toFixed(2),
    vatEur: vat.toFixed(2),
    totalIncVatEur: total.toFixed(2),
    realizedMarginEur: marginEur.toFixed(2),
    pocketMarginPct,
    firedRules,
  };
}
