/**
 * Reproducible Seasonal Forecast Backtest & MOQ/Carton-Pack Snapping (Milestone 3).
 */

export interface ForecastBacktestResult {
  sku: string;
  samples: number;
  mapePct: number;
  biasUnits: number;
  nextPeriodForecast: number;
  bandLow90: number;
  bandHigh90: number;
  recommendedPoUnits: number;
  snappedPoUnits: number;
  moq: number;
  cartonPack: number;
}

export function snapToMoqAndCarton(rawUnits: number, moq: number, cartonPack: number): number {
  const safeMoq = Math.max(1, Math.floor(moq));
  const safePack = Math.max(1, Math.floor(cartonPack));
  const target = Math.max(0, Math.ceil(rawUnits));
  if (target === 0) return 0;
  const floored = Math.max(target, safeMoq);
  return Math.ceil(floored / safePack) * safePack;
}

export function runSeasonalBacktest(
  sku: string,
  actuals: number[],
  seasonalMultipliers: number[],
  opts: { onHand: number; safetyStock: number; moq: number; cartonPack: number },
): ForecastBacktestResult {
  const n = Math.min(actuals.length, seasonalMultipliers.length);
  if (n < 2) {
    throw new Error("Backtest requires at least 2 historical periods.");
  }

  let absPctErrorSum = 0;
  let biasSum = 0;
  const baseMean = actuals.slice(0, n).reduce((a, b) => a + b, 0) / n;
  const multMean = seasonalMultipliers.slice(0, n).reduce((a, b) => a + b, 0) / n || 1;
  const deseasonalizedBase = baseMean / multMean;

  for (let i = 0; i < n; i++) {
    const predicted = deseasonalizedBase * seasonalMultipliers[i];
    const actual = actuals[i];
    biasSum += predicted - actual;
    if (actual > 0) {
      absPctErrorSum += Math.abs(actual - predicted) / actual;
    }
  }

  const mapePct = Math.round((absPctErrorSum / n) * 10000) / 100;
  const biasUnits = Math.round((biasSum / n) * 100) / 100;
  const nextMult = seasonalMultipliers[n - 1] ?? 1;
  const nextPeriodForecast = Math.round(deseasonalizedBase * nextMult);
  const spread = Math.max(1, Math.round(nextPeriodForecast * (mapePct / 100) * 1.645));
  const recommendedPoUnits = Math.max(0, nextPeriodForecast + opts.safetyStock - opts.onHand);
  const snappedPoUnits = snapToMoqAndCarton(recommendedPoUnits, opts.moq, opts.cartonPack);

  return {
    sku,
    samples: n,
    mapePct,
    biasUnits,
    nextPeriodForecast,
    bandLow90: Math.max(0, nextPeriodForecast - spread),
    bandHigh90: nextPeriodForecast + spread,
    recommendedPoUnits,
    snappedPoUnits,
    moq: opts.moq,
    cartonPack: opts.cartonPack,
  };
}
