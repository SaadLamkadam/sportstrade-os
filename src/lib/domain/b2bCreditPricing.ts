import { Money } from "./money";
import { TradeProblemError } from "./errors";

export interface RetailerCreditAccount {
  accountCode: string;
  name: string;
  country: string;
  creditLimitEur: string;
  arCurrentEur: string;
  ar1to30Eur: string;
  ar31to60Eur: string;
  ar61to90Eur: string;
  ar90PlusEur: string;
  pendingAllocationsEur: string;
  paymentScore: number;
}

export interface CreditExposureResult {
  accountCode: string;
  totalExposureEur: string;
  creditLimitEur: string;
  availableCreditEur: string;
  utilizationPct: number;
  overdue60dPlusEur: string;
  onHold: boolean;
  holdReason: string | null;
}

export function evaluateCreditExposure(
  account: RetailerCreditAccount,
  newOrderEur: string = "0.00",
): CreditExposureResult {
  const limit = Money.parse(account.creditLimitEur, "EUR");
  const openAr = Money.parse(account.arCurrentEur)
    .add(Money.parse(account.ar1to30Eur))
    .add(Money.parse(account.ar31to60Eur))
    .add(Money.parse(account.ar61to90Eur))
    .add(Money.parse(account.ar90PlusEur));
  const overdue60 = Money.parse(account.ar61to90Eur).add(Money.parse(account.ar90PlusEur));
  const pending = Money.parse(account.pendingAllocationsEur);
  const proposed = Money.parse(newOrderEur);
  const totalExposure = openAr.add(pending).add(proposed);
  const available = limit.sub(totalExposure);
  const utilPct = limit.units === 0n ? 100 : Math.round((Number(totalExposure.units) / Number(limit.units)) * 1000) / 10;

  let onHold = false;
  let holdReason: string | null = null;
  if (overdue60.units > 0n) {
    onHold = true;
    holdReason = `OVERDUE_60D_HOLD (EUR ${overdue60.toFixed2()} past 60 days)`;
  } else if (totalExposure.gt(limit)) {
    onHold = true;
    holdReason = `CREDIT_LIMIT_EXCEEDED (exposure EUR ${totalExposure.toFixed2()} > limit EUR ${limit.toFixed2()})`;
  }

  return {
    accountCode: account.accountCode,
    totalExposureEur: totalExposure.toFixed2(),
    creditLimitEur: limit.toFixed2(),
    availableCreditEur: available.toFixed2(),
    utilizationPct: utilPct,
    overdue60dPlusEur: overdue60.toFixed2(),
    onHold,
    holdReason,
  };
}

export interface PriceWaterfallInput {
  msrpExVatEur: string;
  wholesaleListEur: string;
  unitLandedCostEur: string;
  volumeDiscountRate: string;
  earlySettlementRebateRate: string;
  coopMarketingAllowanceRate: string;
  freightSubsidyEur: string;
  strictMarginV2?: boolean;
}

export interface PriceWaterfallResult {
  msrpExVatEur: string;
  wholesaleListEur: string;
  volumeDiscountEur: string;
  earlySettlementRebateEur: string;
  coopMarketingAllowanceEur: string;
  freightSubsidyEur: string;
  pocketPriceEur: string;
  unitLandedCostEur: string;
  pocketMarginEur: string;
  pocketMarginPct: number;
  guardrailStatus: "AUTO_APPROVED" | "PENDING_APPROVAL" | "HARD_FLOOR_REJECT";
  targetMarginPct: number;
  hardFloorPct: number;
}

export function computePriceWaterfall(input: PriceWaterfallInput): PriceWaterfallResult {
  const msrp = Money.parse(input.msrpExVatEur);
  const list = Money.parse(input.wholesaleListEur);
  const landed = Money.parse(input.unitLandedCostEur);
  const volDisc = list.mulRate(input.volumeDiscountRate);
  const afterVol = list.sub(volDisc);
  const rebate = afterVol.mulRate(input.earlySettlementRebateRate);
  const coop = afterVol.mulRate(input.coopMarketingAllowanceRate);
  const freight = Money.parse(input.freightSubsidyEur);

  const pocketPrice = afterVol.sub(rebate).sub(coop).sub(freight);
  const pocketMargin = pocketPrice.sub(landed);
  const marginPct =
    pocketPrice.units <= 0n ? -100 : Math.round((Number(pocketMargin.units) / Number(pocketPrice.units)) * 10000) / 100;

  const targetMarginPct = input.strictMarginV2 ? 30.0 : 28.0;
  const hardFloorPct = input.strictMarginV2 ? 20.0 : 18.0;

  let guardrailStatus: PriceWaterfallResult["guardrailStatus"] = "AUTO_APPROVED";
  if (marginPct < hardFloorPct) {
    guardrailStatus = "HARD_FLOOR_REJECT";
  } else if (marginPct < targetMarginPct) {
    guardrailStatus = "PENDING_APPROVAL";
  }

  return {
    msrpExVatEur: msrp.toFixed2(),
    wholesaleListEur: list.toFixed2(),
    volumeDiscountEur: volDisc.toFixed2(),
    earlySettlementRebateEur: rebate.toFixed2(),
    coopMarketingAllowanceEur: coop.toFixed2(),
    freightSubsidyEur: freight.toFixed2(),
    pocketPriceEur: pocketPrice.toFixed2(),
    unitLandedCostEur: landed.toFixed2(),
    pocketMarginEur: pocketMargin.toFixed2(),
    pocketMarginPct: marginPct,
    guardrailStatus,
    targetMarginPct,
    hardFloorPct,
  };
}

export function assertCreditAndMarginForQuote(
  credit: CreditExposureResult,
  waterfall: PriceWaterfallResult,
): void {
  if (credit.onHold) {
    throw new TradeProblemError(
      "ST-2002",
      422,
      "CREDIT_LIMIT_EXCEEDED",
      `B2B quote blocked for ${credit.accountCode}: ${credit.holdReason}.`,
    );
  }
  if (waterfall.guardrailStatus === "HARD_FLOOR_REJECT") {
    throw new TradeProblemError(
      "ST-2003",
      422,
      "MARGIN_FLOOR_BREACH",
      `Pocket margin ${waterfall.pocketMarginPct}% is below hard floor ${waterfall.hardFloorPct}%. Requires admin exception override.`,
    );
  }
}
