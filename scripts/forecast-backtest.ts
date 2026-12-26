import { runSeasonalBacktest } from "../src/lib/domain/forecastBacktest";

const SERIES = [
  {
    sku: "PAD-RKT-PRO",
    actuals: [42, 48, 65, 80, 92, 88, 70, 55, 60, 74, 85, 95],
    multipliers: [0.65, 0.72, 0.95, 1.15, 1.32, 1.25, 1.0, 0.8, 0.88, 1.05, 1.22, 1.35],
    onHand: 36,
    safetyStock: 20,
    moq: 50,
    cartonPack: 12,
  },
  {
    sku: "RUN-SHO-AIR",
    actuals: [110, 120, 145, 160, 175, 168, 150, 130, 140, 155, 170, 185],
    multipliers: [0.75, 0.82, 0.98, 1.08, 1.2, 1.15, 1.02, 0.88, 0.95, 1.06, 1.16, 1.26],
    onHand: 84,
    safetyStock: 40,
    moq: 100,
    cartonPack: 10,
  },
];

console.log("=== SportsTrade OS Seasonal Forecast Backtest (SYNTHETIC) ===");
for (const s of SERIES) {
  const res = runSeasonalBacktest(s.sku, s.actuals, s.multipliers, {
    onHand: s.onHand,
    safetyStock: s.safetyStock,
    moq: s.moq,
    cartonPack: s.cartonPack,
  });
  console.log(
    `SKU=${res.sku} samples=${res.samples} MAPE=${res.mapePct}% next=${res.nextPeriodForecast} band90=[${res.bandLow90},${res.bandHigh90}] rawPO=${res.recommendedPoUnits} snappedPO=${res.snappedPoUnits} (MOQ=${res.moq}, pack=${res.cartonPack})`,
  );
}
