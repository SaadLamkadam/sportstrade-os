import { calculateLandedCost } from "../src/lib/domain/landedCost";
import { buildSerpentineWave } from "../src/lib/domain/wmsReturns";
import { getTradeState } from "../src/lib/store/tradeStore";

const state = getTradeState();
const lc = calculateLandedCost({
  scenario: "BASE_EUR_USD_108",
  oceanFreightEur: "3850.00",
  marineInsuranceRate: "0.0065",
  maltaPortThcEur: "640.00",
  localHaulageHalFarEur: "420.00",
  lines: [
    { sku: "RUN-CARB-01", hsCode: "6404.11.00", quantity: 400, unitFobUsd: "42.00", cbmPerUnit: 0.011, hasFtaCertificate: false },
    { sku: "PAD-PRO-09", hsCode: "9506.51.00", quantity: 220, unitFobUsd: "54.00", cbmPerUnit: 0.015, hasFtaCertificate: false },
    { sku: "FBL-MTC-05", hsCode: "9506.62.00", quantity: 600, unitFobUsd: "9.80", cbmPerUnit: 0.009, hasFtaCertificate: false },
  ],
});
const wave = buildSerpentineWave("WAVE-HF-2026-12A", state.pickTasks);

console.log(JSON.stringify({
  label: "SYNTHETIC_BENCHMARK_SIMULATION",
  landedCostConservationVerified: lc.conservationVerified,
  totalLandedExVatEur: lc.totalLandedExVatEur,
  waveTravelBaselineMeters: wave.estimatedTravelMetersBaseline,
  waveTravelSerpentineMeters: wave.estimatedTravelMetersSerpentine,
  waveTravelReductionPct: wave.travelReductionPct,
}, null, 2));
