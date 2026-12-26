import { Money, sumMoney } from "./money";

export type FxScenario = "BASE_EUR_USD_108" | "USD_SPIKE_100" | "EUR_STRONG_115";

export interface HsTaricRule {
  hsCode: string;
  description: string;
  thirdCountryDutyRate: string;
  ftaPreferentialRate: string;
  ftaOriginLabel: string;
}

export const TARIC_RULES: Record<string, HsTaricRule> = {
  "6404.11.00": {
    hsCode: "6404.11.00",
    description: "Sports footwear, textile uppers",
    thirdCountryDutyRate: "0.1690",
    ftaPreferentialRate: "0.0000",
    ftaOriginLabel: "EU-Vietnam FTA (EUR.1)",
  },
  "9506.51.00": {
    hsCode: "9506.51.00",
    description: "Padel and tennis rackets, strung or carbon",
    thirdCountryDutyRate: "0.0470",
    ftaPreferentialRate: "0.0000",
    ftaOriginLabel: "EU-Vietnam FTA (EUR.1)",
  },
  "9506.62.00": {
    hsCode: "9506.62.00",
    description: "Inflatable match footballs",
    thirdCountryDutyRate: "0.0270",
    ftaPreferentialRate: "0.0000",
    ftaOriginLabel: "GSP+ Certified Origin",
  },
  "6112.41.00": {
    hsCode: "6112.41.00",
    description: "Synthetic performance swim / triathlon wear",
    thirdCountryDutyRate: "0.0800",
    ftaPreferentialRate: "0.0000",
    ftaOriginLabel: "EU-Origin (Portugal Feeder)",
  },
  "2106.90.98": {
    hsCode: "2106.90.98",
    description: "Isotonic sports nutrition gels and food preparations",
    thirdCountryDutyRate: "0.1280",
    ftaPreferentialRate: "0.0000",
    ftaOriginLabel: "EU-Origin / Health Cert CHED-D",
  },
  "2811.21.00": {
    hsCode: "2811.21.00",
    description: "Carbon dioxide pressurized cycling cartridges (UN 1013)",
    thirdCountryDutyRate: "0.0550",
    ftaPreferentialRate: "0.0000",
    ftaOriginLabel: "ADR / IMDG Dangerous Goods",
  },
  "6109.10.00": {
    hsCode: "6109.10.00",
    description: "Custom sublimated teamwear jerseys",
    thirdCountryDutyRate: "0.1200",
    ftaPreferentialRate: "0.0000",
    ftaOriginLabel: "EU-Vietnam / Turkey ATR (EUR.1)",
  },
  "6110.30.00": {
    hsCode: "6110.30.00",
    description: "Synthetic compression apparel",
    thirdCountryDutyRate: "0.1200",
    ftaPreferentialRate: "0.0000",
    ftaOriginLabel: "EU-Origin (Portugal Feeder)",
  },
  "9004.90.00": {
    hsCode: "9004.90.00",
    description: "Anti-fog swim goggles and protective eyewear",
    thirdCountryDutyRate: "0.0290",
    ftaPreferentialRate: "0.0000",
    ftaOriginLabel: "Standard EU MFN",
  },
};

const FX_TO_EUR: Record<FxScenario, string> = {
  BASE_EUR_USD_108: "0.9259", // 1 USD = 0.9259 EUR (1 EUR = 1.08 USD)
  USD_SPIKE_100: "1.0000",    // Parity stress: USD +8%
  EUR_STRONG_115: "0.8696",   // 1 EUR = 1.15 USD
};

export interface LandedCostLineInput {
  sku: string;
  hsCode: string;
  quantity: number;
  unitFobUsd: string;
  cbmPerUnit: number;
  hasFtaCertificate: boolean;
}

export interface LandedCostRequest {
  scenario: FxScenario;
  oceanFreightEur: string;
  marineInsuranceRate: string;
  maltaPortThcEur: string;
  localHaulageHalFarEur: string;
  maltaVatRate?: string; // Default 18% Malta standard VAT
  lines: LandedCostLineInput[];
}

export interface LandedCostLineResult {
  sku: string;
  hsCode: string;
  quantity: number;
  fobTotalEur: string;
  freightAllocatedEur: string;
  insuranceEur: string;
  portThcAllocatedEur: string;
  haulageAllocatedEur: string;
  cifMaltaEur: string;
  dutyRatePct: string;
  dutyEur: string;
  vatBaseEur: string;
  maltaImportVatEur: string;
  totalLandedExVatEur: string;
  unitLandedExVatEur: string;
}

export interface LandedCostResult {
  scenario: FxScenario;
  fxUsdToEur: string;
  totalFobEur: string;
  totalFreightEur: string;
  totalInsuranceEur: string;
  totalPortThcEur: string;
  totalHaulageEur: string;
  totalCifMaltaEur: string;
  totalDutyEur: string;
  totalImportVatEur: string;
  totalLandedExVatEur: string;
  lines: LandedCostLineResult[];
  conservationVerified: boolean;
}

/**
 * Computes exact decimal CIF Malta Freeport landed cost with zero penny drift.
 * Freight, THC, and Hal Far haulage are allocated by CBM weight using largest-remainder distribution.
 */
export function calculateLandedCost(req: LandedCostRequest): LandedCostResult {
  const fxRate = FX_TO_EUR[req.scenario];
  const vatRate = req.maltaVatRate ?? "0.1800";
  const freightTotal = Money.parse(req.oceanFreightEur, "EUR");
  const thcTotal = Money.parse(req.maltaPortThcEur, "EUR");
  const haulageTotal = Money.parse(req.localHaulageHalFarEur, "EUR");

  const cbmWeights = req.lines.map((l) => l.cbmPerUnit * l.quantity);
  const freightShares = freightTotal.allocateByWeights(cbmWeights);
  const thcShares = thcTotal.allocateByWeights(cbmWeights);
  const haulageShares = haulageTotal.allocateByWeights(cbmWeights);

  const lineResults: LandedCostLineResult[] = [];
  const fobList: Money[] = [];
  const insuranceList: Money[] = [];
  const cifList: Money[] = [];
  const dutyList: Money[] = [];
  const vatList: Money[] = [];
  const landedList: Money[] = [];

  for (let i = 0; i < req.lines.length; i++) {
    const line = req.lines[i];
    const rule = TARIC_RULES[line.hsCode] ?? {
      hsCode: line.hsCode,
      description: "General sports equipment",
      thirdCountryDutyRate: "0.0470",
      ftaPreferentialRate: "0.0000",
      ftaOriginLabel: "Standard",
    };
    const fobUsd = Money.parse(line.unitFobUsd, "USD").mulInt(line.quantity);
    const fobEur = fobUsd.convertTo("EUR", fxRate);
    const freightAlloc = freightShares[i];
    const thcAlloc = thcShares[i];
    const haulageAlloc = haulageShares[i];
    const insurance = fobEur.add(freightAlloc).mulRate(req.marineInsuranceRate);
    const cif = fobEur.add(freightAlloc).add(insurance).add(thcAlloc);

    const dutyRate = line.hasFtaCertificate ? rule.ftaPreferentialRate : rule.thirdCountryDutyRate;
    const duty = cif.mulRate(dutyRate);
    const vatBase = cif.add(duty).add(haulageAlloc);
    const importVat = vatBase.mulRate(vatRate);
    const landedExVat = vatBase;
    const unitLanded = landedExVat.divInt(line.quantity);

    fobList.push(fobEur);
    insuranceList.push(insurance);
    cifList.push(cif);
    dutyList.push(duty);
    vatList.push(importVat);
    landedList.push(landedExVat);

    lineResults.push({
      sku: line.sku,
      hsCode: line.hsCode,
      quantity: line.quantity,
      fobTotalEur: fobEur.toFixed2(),
      freightAllocatedEur: freightAlloc.toFixed2(),
      insuranceEur: insurance.toFixed2(),
      portThcAllocatedEur: thcAlloc.toFixed2(),
      haulageAllocatedEur: haulageAlloc.toFixed2(),
      cifMaltaEur: cif.toFixed2(),
      dutyRatePct: `${(Number(dutyRate) * 100).toFixed(2)}%`,
      dutyEur: duty.toFixed2(),
      vatBaseEur: vatBase.toFixed2(),
      maltaImportVatEur: importVat.toFixed2(),
      totalLandedExVatEur: landedExVat.toFixed2(),
      unitLandedExVatEur: unitLanded.toFixed2(),
    });
  }

  const totalFob = sumMoney(fobList);
  const totalInsurance = sumMoney(insuranceList);
  const totalCif = sumMoney(cifList);
  const totalDuty = sumMoney(dutyList);
  const totalVat = sumMoney(vatList);
  const totalLanded = sumMoney(landedList);

  const conservationCheck =
    sumMoney(freightShares).eq(freightTotal) &&
    sumMoney(thcShares).eq(thcTotal) &&
    sumMoney(haulageShares).eq(haulageTotal) &&
    totalFob.add(freightTotal).add(totalInsurance).add(thcTotal).add(totalDuty).add(haulageTotal).eq(totalLanded);

  return {
    scenario: req.scenario,
    fxUsdToEur: fxRate,
    totalFobEur: totalFob.toFixed2(),
    totalFreightEur: freightTotal.toFixed2(),
    totalInsuranceEur: totalInsurance.toFixed2(),
    totalPortThcEur: thcTotal.toFixed2(),
    totalHaulageEur: haulageTotal.toFixed2(),
    totalCifMaltaEur: totalCif.toFixed2(),
    totalDutyEur: totalDuty.toFixed2(),
    totalImportVatEur: totalVat.toFixed2(),
    totalLandedExVatEur: totalLanded.toFixed2(),
    lines: lineResults,
    conservationVerified: conservationCheck,
  };
}
