export interface B2CCheckoutSignalInput {
  orderId: string;
  amountEur: number;
  ipCountry: string;
  shippingCountry: string;
  cardBinCountry: string;
  attemptsLastHour: number;
  distinctSizesInCart: number;
  isFreightForwarder: boolean;
  priorChargebackMatch: boolean;
  threeDsAuthenticated: boolean;
}

export interface FraudScreenResult {
  orderId: string;
  riskScore: number;
  decision: "APPROVE" | "MANUAL_3DS_REVIEW" | "BLOCK_HOLD";
  reasons: string[];
}

export function screenB2CCheckout(
  input: B2CCheckoutSignalInput,
  sizeSweepShieldEnabled: boolean = true,
): FraudScreenResult {
  let score = 0;
  const reasons: string[] = [];

  if (input.ipCountry !== input.shippingCountry) {
    score += 22;
    reasons.push(`IP_SHIP_MISMATCH (${input.ipCountry} vs ${input.shippingCountry})`);
  }
  if (input.cardBinCountry !== input.shippingCountry) {
    score += 18;
    reasons.push(`BIN_SHIP_MISMATCH (${input.cardBinCountry} vs ${input.shippingCountry})`);
  }
  if (input.attemptsLastHour >= 3) {
    score += 24;
    reasons.push(`HIGH_VELOCITY (${input.attemptsLastHour} attempts/hr)`);
  }
  if (sizeSweepShieldEnabled && input.distinctSizesInCart >= 4) {
    score += 28;
    reasons.push(`SIZE_SWEEP_RESALE_PATTERN (${input.distinctSizesInCart} sizes)`);
  }
  if (input.isFreightForwarder) {
    score += 20;
    reasons.push("FREIGHT_FORWARDER_DROP");
  }
  if (input.priorChargebackMatch) {
    score += 45;
    reasons.push("PRIOR_CHARGEBACK_FINGERPRINT");
  }
  if (!input.threeDsAuthenticated && input.amountEur > 150) {
    score += 15;
    reasons.push("MISSING_3DS2_SCA");
  } else if (input.threeDsAuthenticated) {
    score = Math.max(0, score - 12);
  }

  const clamped = Math.min(100, Math.max(0, score));
  const decision: FraudScreenResult["decision"] =
    clamped >= 70 ? "BLOCK_HOLD" : clamped >= 35 ? "MANUAL_3DS_REVIEW" : "APPROVE";

  return { orderId: input.orderId, riskScore: clamped, decision, reasons };
}
