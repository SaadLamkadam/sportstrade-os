import { Money } from "./money";

export interface SlottingItem {
  sku: string;
  size: string;
  color: string;
  currentBin: string;
  currentZone: "A" | "B" | "C";
  monthlyPicks: number;
  unitCubeM3: number;
}

export interface SlottingRecommendation extends SlottingItem {
  recommendedZone: "A" | "B" | "C";
  coi: number;
  misSlotted: boolean;
}

export function classifyAbcSlotting(items: SlottingItem[]): SlottingRecommendation[] {
  const ranked = [...items]
    .map((it) => ({
      ...it,
      coi: Math.round((it.monthlyPicks / Math.max(0.001, it.unitCubeM3)) * 10) / 10,
    }))
    .sort((a, b) => b.monthlyPicks - a.monthlyPicks);

  const totalPicks = ranked.reduce((s, x) => s + x.monthlyPicks, 0) || 1;
  let cumulative = 0;

  return ranked.map((it) => {
    cumulative += it.monthlyPicks / totalPicks;
    const recommendedZone: "A" | "B" | "C" = cumulative <= 0.65 ? "A" : cumulative <= 0.9 ? "B" : "C";
    return {
      ...it,
      recommendedZone,
      misSlotted: it.currentZone !== recommendedZone,
    };
  });
}

export interface PickTask {
  orderId: string;
  sku: string;
  size: string;
  color: string;
  qty: number;
  warehouseBin: string;
  zone: "A" | "B" | "C";
  aisle: number;
  bay: number;
}

export interface WavePickPlan {
  waveId: string;
  totalLines: number;
  totalUnits: number;
  estimatedTravelMetersBaseline: number;
  estimatedTravelMetersSerpentine: number;
  travelReductionPct: number;
  orderedPicks: PickTask[];
}

export function buildSerpentineWave(waveId: string, tasks: PickTask[]): WavePickPlan {
  // Serpentine S-curve routing: odd aisles ascending bay, even aisles descending bay.
  const orderedPicks = [...tasks].sort((a, b) => {
    if (a.zone !== b.zone) return a.zone.localeCompare(b.zone);
    if (a.aisle !== b.aisle) return a.aisle - b.aisle;
    return a.aisle % 2 === 1 ? a.bay - b.bay : b.bay - a.bay;
  });

  const baselineMeters = tasks.length * 18;
  let serpentineMeters = 0;
  for (let i = 0; i < orderedPicks.length; i++) {
    if (i === 0) {
      serpentineMeters += 8;
      continue;
    }
    const prev = orderedPicks[i - 1];
    const curr = orderedPicks[i];
    const aisleDiff = Math.abs(curr.aisle - prev.aisle);
    const bayDiff = Math.abs(curr.bay - prev.bay);
    serpentineMeters += aisleDiff * 7 + bayDiff * 2 + 2;
  }

  const reductionPct =
    baselineMeters === 0 ? 0 : Math.round(((baselineMeters - serpentineMeters) / baselineMeters) * 1000) / 10;

  return {
    waveId,
    totalLines: orderedPicks.length,
    totalUnits: orderedPicks.reduce((s, p) => s + p.qty, 0),
    estimatedTravelMetersBaseline: baselineMeters,
    estimatedTravelMetersSerpentine: serpentineMeters,
    travelReductionPct: Math.max(0, reductionPct),
    orderedPicks,
  };
}

export type ReturnGrade = "GRADE_A_RESTOCK" | "GRADE_B_REFURBISH" | "GRADE_C_DEFECT_CLAIM" | "GRADE_D_WRITEOFF";

export interface ReturnGradeDecision {
  rmaNumber: string;
  grade: ReturnGrade;
  restockToLedger: boolean;
  targetBin: string;
  refurbishCostEur: string;
  supplierClaimEur: string;
  resaleDiscountPct: number;
  summary: string;
}

export function gradeReturnItem(
  rmaNumber: string,
  grade: ReturnGrade,
  quantity: number,
  unitLandedCostEur: string,
): ReturnGradeDecision {
  const unitCost = Money.parse(unitLandedCostEur);
  if (grade === "GRADE_A_RESTOCK") {
    return {
      rmaNumber,
      grade,
      restockToLedger: true,
      targetBin: "HF-A01-02",
      refurbishCostEur: "0.00",
      supplierClaimEur: "0.00",
      resaleDiscountPct: 0,
      summary: `Restock ${quantity} units directly to A-Stock sellable inventory.`,
    };
  }
  if (grade === "GRADE_B_REFURBISH") {
    const refurbCost = Money.parse("4.50").mulInt(quantity);
    return {
      rmaNumber,
      grade,
      restockToLedger: true,
      targetBin: "HF-B04-OUTLET",
      refurbishCostEur: refurbCost.toFixed2(),
      supplierClaimEur: "0.00",
      resaleDiscountPct: 25,
      summary: `Ozone sanitize & re-box (${quantity} units) -> B-Stock Outlet at -25% MSRP.`,
    };
  }
  if (grade === "GRADE_C_DEFECT_CLAIM") {
    const claim = unitCost.mulInt(quantity);
    return {
      rmaNumber,
      grade,
      restockToLedger: false,
      targetBin: "HF-Q09-CLAIM",
      refurbishCostEur: "0.00",
      supplierClaimEur: claim.toFixed2(),
      resaleDiscountPct: 0,
      summary: `Quarantined ${quantity} defect units; vendor chargeback EUR ${claim.toFixed2()} posted to Supplier Scorecard.`,
    };
  }
  return {
    rmaNumber,
    grade,
    restockToLedger: false,
    targetBin: "HF-RECYCLE",
    refurbishCostEur: "0.00",
    supplierClaimEur: "0.00",
    resaleDiscountPct: 0,
    summary: `Write-off ${quantity} unsellable units to certified sports textile recycling.`,
  };
}
