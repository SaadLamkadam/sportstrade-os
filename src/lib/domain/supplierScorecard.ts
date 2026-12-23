export interface SupplierMetrics {
  code: string;
  name: string;
  country: string;
  primaryCategory: string;
  otifPct: number;
  leadTimeMeanDays: number;
  leadTimeStdDays: number;
  defectRatePct: number;
  complianceAccPct: number;
}

export interface SupplierScorecard extends SupplierMetrics {
  compositeScore: number;
  tier: "A-Preferred" | "B-Approved" | "C-Probation" | "Blocked";
  recommendation: string;
}

export function scoreSupplier(m: SupplierMetrics): SupplierScorecard {
  const otifPts = Math.min(100, Math.max(0, m.otifPct)) * 0.35;
  const defectPts = Math.max(0, 100 - m.defectRatePct * 12) * 0.25;
  const ltStabilityPts = Math.max(0, 100 - m.leadTimeStdDays * 6) * 0.2;
  const compliancePts = Math.min(100, Math.max(0, m.complianceAccPct)) * 0.2;
  const compositeScore = Math.round((otifPts + defectPts + ltStabilityPts + compliancePts) * 10) / 10;

  let tier: SupplierScorecard["tier"] = "A-Preferred";
  let recommendation = "Eligible for automated replenishment and peak-season allocation.";
  if (compositeScore < 60 || m.defectRatePct > 4.5) {
    tier = "Blocked";
    recommendation = "Freeze new POs until corrective action plan (CAPA) and AQL 1.5 audit pass.";
  } else if (compositeScore < 75) {
    tier = "C-Probation";
    recommendation = "Shift 30% safety buffer to secondary EU feeder supplier; enforce 100% pre-shipment inspection.";
  } else if (compositeScore < 88) {
    tier = "B-Approved";
    recommendation = "Standard PO schedule; monitor lead-time variance ahead of seasonal peak.";
  }

  return { ...m, compositeScore, tier, recommendation };
}
