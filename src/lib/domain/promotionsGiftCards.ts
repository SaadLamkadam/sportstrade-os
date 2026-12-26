import { Money } from "./money";
import { nowUtc, TradeProblemError } from "./errors";
import type { ShopChannelType } from "./policyRulesEngine";

export type PromotionKind = "PERCENTAGE" | "FIXED_AMOUNT" | "BUY_X_GET_Y" | "FREE_SHIPPING";

export interface PromotionRule {
  id: string;
  code: string;
  title: string;
  kind: PromotionKind;
  valuePct?: number;
  fixedAmountEur?: string;
  buyQty?: number;
  getFreeQty?: number;
  minSubtotalEur: string;
  allowedChannels?: ShopChannelType[];
  allowedSkus?: string[];
  stackable: boolean;
  maxUses: number;
  usedCount: number;
  startsAtUtc: string;
  expiresAtUtc: string;
  active: boolean;
}

export interface PromotionEvalResult {
  subtotalExVatEur: string;
  discountExVatEur: string;
  adjustedSubtotalExVatEur: string;
  shippingEur: string;
  adjustedShippingEur: string;
  appliedCodes: string[];
  breakdown: Array<{ code: string; title: string; discountEur: string }>;
}

export interface GiftCardTransaction {
  id: string;
  kind: "ISSUE" | "REDEEM" | "REFUND_CREDIT";
  amountEur: string;
  balanceAfterEur: string;
  referenceId: string;
  occurredAtUtc: string;
}

export interface GiftCardAccount {
  code: string;
  initialBalanceEur: string;
  remainingBalanceEur: string;
  currency: "EUR";
  issuedToEmail: string;
  source: "PURCHASED" | "RMA_STORE_CREDIT" | "GOODWILL";
  linkedRmaId?: string | null;
  active: boolean;
  expiresAtUtc: string;
  transactions: GiftCardTransaction[];
}

export function evaluatePromotions(input: {
  lines: Array<{ sku: string; quantity: number; unitPriceEur: string }>;
  channel: ShopChannelType;
  shippingEur: string;
  promoCodes: string[];
  rules: PromotionRule[];
  nowIsoUtc?: string;
}): PromotionEvalResult {
  const ts = input.nowIsoUtc ?? nowUtc();
  const nowMs = Date.parse(ts);
  let subtotal = Money.zero("EUR");
  for (const line of input.lines) {
    if (line.quantity > 0) {
      subtotal = subtotal.add(Money.parse(line.unitPriceEur).mulInt(line.quantity));
    }
  }
  const shipping = Money.parse(input.shippingEur || "0.00");
  const uniqueCodes = [...new Set(input.promoCodes.map((c) => c.trim().toUpperCase()).filter(Boolean))];

  if (uniqueCodes.length === 0) {
    return {
      subtotalExVatEur: subtotal.toFixed2(),
      discountExVatEur: "0.00",
      adjustedSubtotalExVatEur: subtotal.toFixed2(),
      shippingEur: shipping.toFixed2(),
      adjustedShippingEur: shipping.toFixed2(),
      appliedCodes: [],
      breakdown: [],
    };
  }

  const matched: PromotionRule[] = uniqueCodes.map((code) => {
    const rule = input.rules.find((r) => r.code.toUpperCase() === code);
    if (!rule || !rule.active) {
      throw new TradeProblemError("ST-3011", 422, "PROMOTION_INVALID_OR_INELIGIBLE", `Promotion code "${code}" is invalid or inactive.`);
    }
    if (nowMs < Date.parse(rule.startsAtUtc) || nowMs > Date.parse(rule.expiresAtUtc)) {
      throw new TradeProblemError("ST-3011", 422, "PROMOTION_INVALID_OR_INELIGIBLE", `Promotion code "${code}" is expired or not yet active.`);
    }
    if (rule.usedCount >= rule.maxUses) {
      throw new TradeProblemError("ST-3011", 422, "PROMOTION_INVALID_OR_INELIGIBLE", `Promotion code "${code}" has reached its usage limit.`);
    }
    if (rule.allowedChannels && rule.allowedChannels.length > 0 && !rule.allowedChannels.includes(input.channel)) {
      throw new TradeProblemError("ST-3011", 422, "PROMOTION_INVALID_OR_INELIGIBLE", `Promotion code "${code}" is not eligible for channel "${input.channel}".`);
    }
    if (subtotal.units < Money.parse(rule.minSubtotalEur).units) {
      throw new TradeProblemError("ST-3011", 422, "PROMOTION_INVALID_OR_INELIGIBLE", `Order subtotal EUR ${subtotal.toFixed2()} is below minimum EUR ${rule.minSubtotalEur} for "${code}".`);
    }
    return rule;
  });

  if (matched.length > 1 && matched.some((r) => !r.stackable)) {
    throw new TradeProblemError("ST-3011", 422, "PROMOTION_INVALID_OR_INELIGIBLE", "One or more selected promotion codes cannot be stacked together.");
  }

  let totalDiscount = Money.zero("EUR");
  let adjustedShipping = shipping;
  const breakdown: Array<{ code: string; title: string; discountEur: string }> = [];

  for (const rule of matched) {
    const eligibleLines = rule.allowedSkus && rule.allowedSkus.length > 0
      ? input.lines.filter((l) => rule.allowedSkus!.includes(l.sku))
      : input.lines;
    const eligibleSubtotal = eligibleLines.reduce(
      (acc, l) => acc.add(Money.parse(l.unitPriceEur).mulInt(Math.max(0, l.quantity))),
      Money.zero("EUR"),
    );

    let disc = Money.zero("EUR");
    if (rule.kind === "PERCENTAGE") {
      disc = eligibleSubtotal.mulRate(((rule.valuePct ?? 0) / 100).toFixed(4));
    } else if (rule.kind === "FIXED_AMOUNT") {
      const fixed = Money.parse(rule.fixedAmountEur ?? "0.00");
      disc = fixed.units > eligibleSubtotal.units ? eligibleSubtotal : fixed;
    } else if (rule.kind === "BUY_X_GET_Y") {
      const buy = Math.max(1, rule.buyQty ?? 2);
      const free = Math.max(1, rule.getFreeQty ?? 1);
      const prices: Money[] = [];
      for (const l of eligibleLines) {
        const unit = Money.parse(l.unitPriceEur);
        for (let i = 0; i < l.quantity; i++) prices.push(unit);
      }
      prices.sort((a, b) => (a.units < b.units ? -1 : a.units > b.units ? 1 : 0));
      const freeCount = Math.floor(prices.length / (buy + free)) * free;
      for (let i = 0; i < freeCount; i++) disc = disc.add(prices[i]);
    } else if (rule.kind === "FREE_SHIPPING") {
      disc = adjustedShipping;
      adjustedShipping = Money.zero("EUR");
    }

    if (rule.kind !== "FREE_SHIPPING") {
      const remaining = subtotal.units > totalDiscount.units ? subtotal.sub(totalDiscount) : Money.zero("EUR");
      if (disc.units > remaining.units) disc = remaining;
      totalDiscount = totalDiscount.add(disc);
    }

    breakdown.push({ code: rule.code, title: rule.title, discountEur: disc.toFixed2() });
  }

  const adjustedSubtotal = subtotal.units > totalDiscount.units ? subtotal.sub(totalDiscount) : Money.zero("EUR");
  return {
    subtotalExVatEur: subtotal.toFixed2(),
    discountExVatEur: totalDiscount.toFixed2(),
    adjustedSubtotalExVatEur: adjustedSubtotal.toFixed2(),
    shippingEur: shipping.toFixed2(),
    adjustedShippingEur: adjustedShipping.toFixed2(),
    appliedCodes: matched.map((r) => r.code),
    breakdown,
  };
}

export function issueGiftCard(input: {
  code: string;
  initialBalanceEur: string;
  issuedToEmail: string;
  source: "PURCHASED" | "RMA_STORE_CREDIT" | "GOODWILL";
  linkedRmaId?: string | null;
  expiresAtUtc?: string;
}): GiftCardAccount {
  const code = input.code.trim().toUpperCase();
  const amt = Money.parse(input.initialBalanceEur);
  if (amt.units <= 0n) {
    throw new TradeProblemError("ST-3012", 422, "GIFT_CARD_INSUFFICIENT_OR_INACTIVE", "Gift card initial balance must be positive.");
  }
  const ts = nowUtc();
  return {
    code,
    initialBalanceEur: amt.toFixed2(),
    remainingBalanceEur: amt.toFixed2(),
    currency: "EUR",
    issuedToEmail: input.issuedToEmail.trim(),
    source: input.source,
    linkedRmaId: input.linkedRmaId ?? null,
    active: true,
    expiresAtUtc: input.expiresAtUtc ?? "2029-12-31T23:59:59.000Z",
    transactions: [
      {
        id: `GCT-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        kind: "ISSUE",
        amountEur: amt.toFixed2(),
        balanceAfterEur: amt.toFixed2(),
        referenceId: input.linkedRmaId ?? code,
        occurredAtUtc: ts,
      },
    ],
  };
}

export function redeemGiftCard(
  card: GiftCardAccount,
  amountEur: string,
  referenceId: string,
  nowIsoUtc?: string,
): GiftCardAccount {
  const ts = nowIsoUtc ?? nowUtc();
  if (!card.active || Date.parse(ts) > Date.parse(card.expiresAtUtc)) {
    throw new TradeProblemError("ST-3012", 422, "GIFT_CARD_INSUFFICIENT_OR_INACTIVE", `Gift card "${card.code}" is inactive or expired.`);
  }
  const reqAmt = Money.parse(amountEur);
  const current = Money.parse(card.remainingBalanceEur);
  if (reqAmt.units <= 0n) {
    throw new TradeProblemError("ST-3012", 422, "GIFT_CARD_INSUFFICIENT_OR_INACTIVE", "Redemption amount must be greater than zero.");
  }
  if (reqAmt.units > current.units) {
    throw new TradeProblemError(
      "ST-3012",
      422,
      "GIFT_CARD_INSUFFICIENT_OR_INACTIVE",
      `Gift card "${card.code}" balance EUR ${current.toFixed2()} is below requested EUR ${reqAmt.toFixed2()}.`,
    );
  }
  const next = current.sub(reqAmt);
  return {
    ...card,
    remainingBalanceEur: next.toFixed2(),
    transactions: [
      ...card.transactions,
      {
        id: `GCT-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        kind: "REDEEM",
        amountEur: reqAmt.toFixed2(),
        balanceAfterEur: next.toFixed2(),
        referenceId,
        occurredAtUtc: ts,
      },
    ],
  };
}

export function refundToGiftCard(
  card: GiftCardAccount,
  amountEur: string,
  referenceId: string,
  nowIsoUtc?: string,
): GiftCardAccount {
  const ts = nowIsoUtc ?? nowUtc();
  const addAmt = Money.parse(amountEur);
  if (addAmt.units <= 0n) {
    throw new TradeProblemError("ST-3012", 422, "GIFT_CARD_INSUFFICIENT_OR_INACTIVE", "Refund credit amount must be greater than zero.");
  }
  const next = Money.parse(card.remainingBalanceEur).add(addAmt);
  return {
    ...card,
    active: true,
    remainingBalanceEur: next.toFixed2(),
    transactions: [
      ...card.transactions,
      {
        id: `GCT-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        kind: "REFUND_CREDIT",
        amountEur: addAmt.toFixed2(),
        balanceAfterEur: next.toFixed2(),
        referenceId,
        occurredAtUtc: ts,
      },
    ],
  };
}
