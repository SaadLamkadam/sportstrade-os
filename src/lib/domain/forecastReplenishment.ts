export const EU_SHOE_SIZE_CURVE: Record<string, number> = {
  "EU 39": 0.08,
  "EU 40": 0.13,
  "EU 41": 0.19,
  "EU 42": 0.24,
  "EU 43": 0.18,
  "EU 44": 0.12,
  "EU 45": 0.06,
};

export const MALTA_SEASONALITY_INDEX: Record<string, number[]> = {
  Footwear: [0.85, 0.9, 1.05, 1.1, 1.05, 0.95, 0.85, 1.15, 1.2, 1.15, 0.95, 0.8],
  Padel: [1.0, 1.0, 1.05, 1.1, 1.1, 1.05, 0.95, 0.95, 1.05, 1.0, 0.9, 0.85],
  Triathlon: [0.55, 0.65, 0.9, 1.25, 1.45, 1.55, 1.5, 1.35, 1.15, 0.75, 0.45, 0.45],
  Football: [0.9, 0.9, 0.95, 0.85, 0.75, 0.65, 0.7, 1.35, 1.45, 1.3, 1.15, 1.05],
};

export interface ReplenishmentInput {
  sku: string;
  category: keyof typeof MALTA_SEASONALITY_INDEX;
  monthIndex0to11: number;
  baseWeeklyDemandUnits: number;
  dailyDemandStdDev: number;
  leadTimeDays: number;
  leadTimeStdDays: number;
  serviceLevelZ: number; // 1.65 = 95%, 2.05 = 98%
  currentAvailable: number;
  inTransit: number;
  moq: number;
  cartonPackMultiple: number;
  cbmPerUnit: number;
}

export interface ReplenishmentResult {
  sku: string;
  seasonalityFactor: number;
  seasonalDailyDemand: number;
  safetyStockUnits: number;
  reorderPointUnits: number;
  inventoryPositionUnits: number;
  rawOrderQty: number;
  snappedPoQty: number;
  estimatedCbm: number;
  containerFillPct40Hc: number;
  sizeCurveBreakdown: { size: string; weightPct: number; units: number }[];
  action: "ORDER_NOW" | "HOLD_SUFFICIENT";
}

export function optimizeReplenishment(input: ReplenishmentInput): ReplenishmentResult {
  const curve = MALTA_SEASONALITY_INDEX[input.category] ?? MALTA_SEASONALITY_INDEX.Footwear;
  const factor = curve[Math.max(0, Math.min(11, input.monthIndex0to11))];
  const seasonalDaily = (input.baseWeeklyDemandUnits / 7) * factor;

  // Exact safety stock under both demand and lead-time uncertainty:
  // SS = Z * sqrt(LT * sigma_d^2 + d^2 * sigma_LT^2)
  const variance =
    input.leadTimeDays * input.dailyDemandStdDev ** 2 +
    seasonalDaily ** 2 * input.leadTimeStdDays ** 2;
  const safetyStock = Math.ceil(input.serviceLevelZ * Math.sqrt(Math.max(0, variance)));
  const reorderPoint = Math.ceil(seasonalDaily * input.leadTimeDays + safetyStock);
  const inventoryPosition = input.currentAvailable + input.inTransit;

  const targetCoverUnits = Math.ceil(seasonalDaily * (input.leadTimeDays + 28) + safetyStock);
  const rawOrderQty = inventoryPosition <= reorderPoint ? Math.max(0, targetCoverUnits - inventoryPosition) : 0;

  let snappedPoQty = 0;
  if (rawOrderQty > 0) {
    const withMoq = Math.max(input.moq, rawOrderQty);
    const mult = Math.max(1, input.cartonPackMultiple);
    snappedPoQty = Math.ceil(withMoq / mult) * mult;
  }

  const estimatedCbm = Math.round(snappedPoQty * input.cbmPerUnit * 100) / 100;
  // Standard 40ft High-Cube usable volume ~67.7 CBM.
  const containerFillPct40Hc = Math.round((estimatedCbm / 67.7) * 1000) / 10;

  const sizeEntries = Object.entries(EU_SHOE_SIZE_CURVE);
  let remaining = snappedPoQty;
  const sizeCurveBreakdown = sizeEntries.map(([size, w], idx) => {
    const units =
      idx === sizeEntries.length - 1
        ? remaining
        : Math.round(snappedPoQty * w);
    remaining -= units;
    return { size, weightPct: Math.round(w * 100), units: Math.max(0, units) };
  });

  return {
    sku: input.sku,
    seasonalityFactor: factor,
    seasonalDailyDemand: Math.round(seasonalDaily * 100) / 100,
    safetyStockUnits: safetyStock,
    reorderPointUnits: reorderPoint,
    inventoryPositionUnits: inventoryPosition,
    rawOrderQty,
    snappedPoQty,
    estimatedCbm,
    containerFillPct40Hc,
    sizeCurveBreakdown,
    action: snappedPoQty > 0 ? "ORDER_NOW" : "HOLD_SUFFICIENT",
  };
}
