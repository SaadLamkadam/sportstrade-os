/**
 * Shipping Rate & EU VAT / Reverse-Charge Resolver (Milestone 2).
 * All rates are explicit reference tables (SYNTHETIC) for Malta-EU sports trade.
 */

import { Money } from "./money";

export type ShippingZone = "MT_DOMESTIC" | "EU_SCHENGEN" | "UK_EXPORT" | "ROW_AIR";

export interface ShippingQuoteInput {
  destinationCountryIso: string; // e.g. "MT", "IT", "DE", "GB", "US"
  weightKg: number;
  cbm: number;
  subtotalExVatEur: string;
  isB2b: boolean;
  validEuVatNumber?: string;
}

export interface ShippingTaxQuote {
  zone: ShippingZone;
  carrierLabel: string;
  shippingEur: string;
  vatRatePct: number;
  reverseChargeApplied: boolean;
  vatEur: string;
  totalEur: string;
  transitDays: string;
  note: string;
}

const EU_VAT_RATES: Record<string, number> = {
  MT: 18,
  IT: 22,
  DE: 19,
  FR: 20,
  ES: 21,
  NL: 21,
  BE: 21,
  AT: 20,
  PT: 23,
  IE: 23,
  GR: 24,
  CY: 19,
  SE: 25,
  DK: 25,
  FI: 25.5,
  PL: 23,
};

export function resolveShippingZone(countryIso: string): ShippingZone {
  const c = countryIso.trim().toUpperCase();
  if (c === "MT") return "MT_DOMESTIC";
  if (c in EU_VAT_RATES) return "EU_SCHENGEN";
  if (c === "GB" || c === "UK") return "UK_EXPORT";
  return "ROW_AIR";
}

export function resolveShippingAndTax(input: ShippingQuoteInput): ShippingTaxQuote {
  const country = input.destinationCountryIso.trim().toUpperCase();
  const zone = resolveShippingZone(country);
  const weight = Math.max(0.1, Number(input.weightKg) || 0.5);
  const volumetricWeight = Math.max(0, Number(input.cbm) || 0) * 200;
  const chargeableKg = Math.max(weight, volumetricWeight);

  let baseEur = 6.5;
  let perKgEur = 0.8;
  let carrierLabel = "Malta Local Courier (Sandbox)";
  let transitDays = "1-2 business days";

  if (zone === "EU_SCHENGEN") {
    baseEur = 18.0;
    perKgEur = 2.4;
    carrierLabel = "EU Road Express (Sandbox)";
    transitDays = "3-5 business days";
  } else if (zone === "UK_EXPORT") {
    baseEur = 28.0;
    perKgEur = 3.8;
    carrierLabel = "DHL Express UK (Sandbox)";
    transitDays = "2-4 business days";
  } else if (zone === "ROW_AIR") {
    baseEur = 45.0;
    perKgEur = 6.5;
    carrierLabel = "DHL Express Air (Sandbox)";
    transitDays = "4-7 business days";
  }

  const shippingMoney = Money.parse(baseEur).add(Money.parse(chargeableKg * perKgEur));
  const subtotalMoney = Money.parse(input.subtotalExVatEur);
  const taxableBase = subtotalMoney.add(shippingMoney);

  const hasValidEuVatFormat =
    Boolean(input.validEuVatNumber) && /^[A-Z]{2}[A-Z0-9]{6,12}$/.test(input.validEuVatNumber!.trim().toUpperCase());
  const isCrossBorderEu = zone === "EU_SCHENGEN" && country !== "MT";
  const reverseChargeApplied = Boolean(input.isB2b && isCrossBorderEu && hasValidEuVatFormat);

  let vatRatePct = 0;
  let note = "Export zero-rated outside EU VAT area.";
  if (reverseChargeApplied) {
    vatRatePct = 0;
    note = `EU B2B Reverse Charge applied (Article 196 Directive 2006/112/EC) for VAT ID ${input.validEuVatNumber!.trim().toUpperCase()}.`;
  } else if (country in EU_VAT_RATES) {
    vatRatePct = EU_VAT_RATES[country];
    note = country === "MT" ? "Malta domestic standard VAT 18%." : `EU destination VAT ${vatRatePct}% applied (${country}).`;
  }

  const vatMoney = taxableBase.mulRate((vatRatePct / 100).toFixed(4));
  const totalMoney = taxableBase.add(vatMoney);

  return {
    zone,
    carrierLabel,
    shippingEur: shippingMoney.toFixed2(),
    vatRatePct,
    reverseChargeApplied,
    vatEur: vatMoney.toFixed2(),
    totalEur: totalMoney.toFixed2(),
    transitDays,
    note,
  };
}
