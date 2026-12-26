/**
 * Per-Article Operational Workflow Engine (Zero Fake Layer).
 *
 * Different sports articles require genuinely different customs docs, bin storage,
 * serial/FEFO tracking, carrier modes, customization QC, prepack multiples, and RMA rules.
 */

import { TradeProblemError } from "./errors";
import { Money } from "./money";
import type { ReturnGrade } from "./wmsReturns";

export type ArticleWorkflowType =
  | "SIZE_CURVE_FOOTWEAR"
  | "SERIALIZED_CARBON_GEAR"
  | "HYGIENE_SEALED_APPAREL"
  | "FEFO_EXPIRY_NUTRITION"
  | "HAZMAT_PRESSURIZED_LIION"
  | "BESPOKE_CLUB_CUSTOMIZATION"
  | "STANDARD_TEAM_GEAR";

export type CarrierMode = "SURFACE_ADR" | "AIR_EXPRESS";

export interface ArticleWorkflowProfile {
  workflowType: ArticleWorkflowType;
  label: string;
  badgeTone: "cobalt" | "teal" | "amber";
  requiredCustomsDocs: string[];
  b2bCasePackMultiple: number;
  requiresSerialTracking: boolean;
  requiresFefoLotExpiry: boolean;
  minShelfLifeDaysB2b: number;
  minShelfLifeDaysB2c: number;
  hazmatUnCode: string | null;
  allowedCarrierModes: CarrierMode[];
  requiredBinPrefix: string | null;
  requiresCustomizationQc: boolean;
  allowBuyerRemorseRma: boolean;
  hygieneSealRequiredForGradeA: boolean;
  allowedReturnGrades: ReturnGrade[];
  refurbUnitCostEur: string;
  refurbDiscountPct: number;
}

export interface SerialUnitRecord {
  serialNumber: string;
  sku: string;
  status: "IN_STOCK" | "SHIPPED" | "RETURNED_DEFECT" | "SCRAPPED";
  orderId: string | null;
  registeredAtUtc: string;
}

export interface FefoLotRecord {
  lotNo: string;
  sku: string;
  expiryUtc: string;
  availableQty: number;
  receivedAtUtc: string;
}

export interface VariantLike {
  sku: string;
  category?: string;
  hsCode?: string;
  workflowType?: string;
}

export function resolveArticleWorkflowProfile(variant: VariantLike): ArticleWorkflowProfile {
  const sku = variant.sku.trim().toUpperCase();
  const cat = (variant.category ?? "").trim().toLowerCase();
  const hs = (variant.hsCode ?? "").trim();
  const explicit = variant.workflowType as ArticleWorkflowType | undefined;

  if (explicit === "BESPOKE_CLUB_CUSTOMIZATION" || sku.startsWith("KIT-") || cat.includes("custom teamwear")) {
    return {
      workflowType: "BESPOKE_CLUB_CUSTOMIZATION",
      label: "Bespoke Club Kit",
      badgeTone: "amber",
      requiredCustomsDocs: ["CI", "PL", "BL", "TARIC", "EUR1"],
      b2bCasePackMultiple: 1,
      requiresSerialTracking: false,
      requiresFefoLotExpiry: false,
      minShelfLifeDaysB2b: 0,
      minShelfLifeDaysB2c: 0,
      hazmatUnCode: null,
      allowedCarrierModes: ["SURFACE_ADR", "AIR_EXPRESS"],
      requiredBinPrefix: null,
      requiresCustomizationQc: true,
      allowBuyerRemorseRma: false,
      hygieneSealRequiredForGradeA: false,
      allowedReturnGrades: ["GRADE_B_REFURBISH", "GRADE_C_DEFECT_CLAIM", "GRADE_D_WRITEOFF"],
      refurbUnitCostEur: "6.00",
      refurbDiscountPct: 35,
    };
  }

  if (
    explicit === "HAZMAT_PRESSURIZED_LIION" ||
    sku.includes("CO2") ||
    cat.includes("hazmat") ||
    hs.startsWith("2811") ||
    hs.startsWith("8507")
  ) {
    return {
      workflowType: "HAZMAT_PRESSURIZED_LIION",
      label: "Hazmat UN1013",
      badgeTone: "amber",
      requiredCustomsDocs: ["CI", "PL", "BL", "TARIC", "MSDS_SAFETY_SHEET", "IMDG_DGD"],
      b2bCasePackMultiple: 1,
      requiresSerialTracking: false,
      requiresFefoLotExpiry: false,
      minShelfLifeDaysB2b: 0,
      minShelfLifeDaysB2c: 0,
      hazmatUnCode: "UN1013",
      allowedCarrierModes: ["SURFACE_ADR"],
      requiredBinPrefix: "HF-HZ-",
      requiresCustomizationQc: false,
      allowBuyerRemorseRma: true,
      hygieneSealRequiredForGradeA: false,
      allowedReturnGrades: ["GRADE_A_RESTOCK", "GRADE_C_DEFECT_CLAIM", "GRADE_D_WRITEOFF"],
      refurbUnitCostEur: "0.00",
      refurbDiscountPct: 0,
    };
  }

  if (
    explicit === "FEFO_EXPIRY_NUTRITION" ||
    sku.startsWith("NUT-") ||
    cat.includes("nutrition") ||
    hs.startsWith("2106")
  ) {
    return {
      workflowType: "FEFO_EXPIRY_NUTRITION",
      label: "FEFO Expiry Lot",
      badgeTone: "teal",
      requiredCustomsDocs: ["CI", "PL", "BL", "TARIC", "PORT_HEALTH_CHED_D", "BATCH_COA"],
      b2bCasePackMultiple: 1,
      requiresSerialTracking: false,
      requiresFefoLotExpiry: true,
      minShelfLifeDaysB2b: 30,
      minShelfLifeDaysB2c: 7,
      hazmatUnCode: null,
      allowedCarrierModes: ["SURFACE_ADR", "AIR_EXPRESS"],
      requiredBinPrefix: null,
      requiresCustomizationQc: false,
      allowBuyerRemorseRma: true,
      hygieneSealRequiredForGradeA: false,
      allowedReturnGrades: ["GRADE_C_DEFECT_CLAIM", "GRADE_D_WRITEOFF"],
      refurbUnitCostEur: "0.00",
      refurbDiscountPct: 0,
    };
  }

  if (
    explicit === "HYGIENE_SEALED_APPAREL" ||
    sku.startsWith("TRI-") ||
    sku.startsWith("SWM-") ||
    cat.includes("triathlon") ||
    hs.startsWith("6112") ||
    hs.startsWith("9004")
  ) {
    return {
      workflowType: "HYGIENE_SEALED_APPAREL",
      label: "Hygiene-Sealed",
      badgeTone: "teal",
      requiredCustomsDocs: ["CI", "PL", "BL", "TARIC", "REACH_OEKO_TEX"],
      b2bCasePackMultiple: 1,
      requiresSerialTracking: false,
      requiresFefoLotExpiry: false,
      minShelfLifeDaysB2b: 0,
      minShelfLifeDaysB2c: 0,
      hazmatUnCode: null,
      allowedCarrierModes: ["SURFACE_ADR", "AIR_EXPRESS"],
      requiredBinPrefix: null,
      requiresCustomizationQc: false,
      allowBuyerRemorseRma: true,
      hygieneSealRequiredForGradeA: true,
      allowedReturnGrades: ["GRADE_A_RESTOCK", "GRADE_B_REFURBISH", "GRADE_C_DEFECT_CLAIM", "GRADE_D_WRITEOFF"],
      refurbUnitCostEur: "7.50",
      refurbDiscountPct: 25,
    };
  }

  if (
    explicit === "SERIALIZED_CARBON_GEAR" ||
    sku.startsWith("PAD-") ||
    cat.includes("padel") ||
    hs.startsWith("9506.51")
  ) {
    return {
      workflowType: "SERIALIZED_CARBON_GEAR",
      label: "Serialized Carbon",
      badgeTone: "cobalt",
      requiredCustomsDocs: ["CI", "PL", "BL", "TARIC", "EUR1", "CE_GPSR_DOSSIER"],
      b2bCasePackMultiple: 1,
      requiresSerialTracking: true,
      requiresFefoLotExpiry: false,
      minShelfLifeDaysB2b: 0,
      minShelfLifeDaysB2c: 0,
      hazmatUnCode: null,
      allowedCarrierModes: ["SURFACE_ADR", "AIR_EXPRESS"],
      requiredBinPrefix: null,
      requiresCustomizationQc: false,
      allowBuyerRemorseRma: true,
      hygieneSealRequiredForGradeA: false,
      allowedReturnGrades: ["GRADE_A_RESTOCK", "GRADE_B_REFURBISH", "GRADE_C_DEFECT_CLAIM", "GRADE_D_WRITEOFF"],
      refurbUnitCostEur: "9.00",
      refurbDiscountPct: 20,
    };
  }

  if (explicit === "SIZE_CURVE_FOOTWEAR" || cat.includes("footwear") || hs.startsWith("6404")) {
    return {
      workflowType: "SIZE_CURVE_FOOTWEAR",
      label: "Size-Curve Footwear",
      badgeTone: "cobalt",
      requiredCustomsDocs: ["CI", "PL", "BL", "TARIC", "EUR1"],
      b2bCasePackMultiple: 6,
      requiresSerialTracking: false,
      requiresFefoLotExpiry: false,
      minShelfLifeDaysB2b: 0,
      minShelfLifeDaysB2c: 0,
      hazmatUnCode: null,
      allowedCarrierModes: ["SURFACE_ADR", "AIR_EXPRESS"],
      requiredBinPrefix: null,
      requiresCustomizationQc: false,
      allowBuyerRemorseRma: true,
      hygieneSealRequiredForGradeA: false,
      allowedReturnGrades: ["GRADE_A_RESTOCK", "GRADE_B_REFURBISH", "GRADE_C_DEFECT_CLAIM", "GRADE_D_WRITEOFF"],
      refurbUnitCostEur: "4.50",
      refurbDiscountPct: 25,
    };
  }

  return {
    workflowType: "STANDARD_TEAM_GEAR",
    label: "Standard Team Gear",
    badgeTone: "cobalt",
    requiredCustomsDocs: ["CI", "PL", "BL", "TARIC"],
    b2bCasePackMultiple: 1,
    requiresSerialTracking: false,
    requiresFefoLotExpiry: false,
    minShelfLifeDaysB2b: 0,
    minShelfLifeDaysB2c: 0,
    hazmatUnCode: null,
    allowedCarrierModes: ["SURFACE_ADR", "AIR_EXPRESS"],
    requiredBinPrefix: null,
    requiresCustomizationQc: false,
    allowBuyerRemorseRma: true,
    hygieneSealRequiredForGradeA: false,
    allowedReturnGrades: ["GRADE_A_RESTOCK", "GRADE_B_REFURBISH", "GRADE_C_DEFECT_CLAIM", "GRADE_D_WRITEOFF"],
    refurbUnitCostEur: "3.50",
    refurbDiscountPct: 20,
  };
}

export function assertB2bPrepackCompliance(
  profile: ArticleWorkflowProfile,
  quantity: number,
  enforcePrepack = false,
  allowBrokenPackOverride = false,
): void {
  if (!enforcePrepack || allowBrokenPackOverride || profile.b2bCasePackMultiple <= 1) {
    return;
  }
  if (quantity % profile.b2bCasePackMultiple !== 0) {
    throw new TradeProblemError(
      "ST-3010",
      422,
      "PREPACK_ASSORTMENT_VIOLATION",
      `${profile.label} B2B prepack orders must be a multiple of ${profile.b2bCasePackMultiple} pairs (received ${quantity}).`,
    );
  }
}

export function allocateFefoLot(
  lots: FefoLotRecord[],
  sku: string,
  quantity: number,
  channel: "B2B" | "B2C" = "B2B",
  referenceUtc: string = new Date().toISOString(),
): Array<{ lotNo: string; quantity: number; expiryUtc: string }> {
  const refMs = Date.parse(referenceUtc);
  const minDays = channel === "B2B" ? 30 : 7;
  const minExpiryMs = refMs + minDays * 24 * 60 * 60 * 1000;

  const eligible = lots
    .filter((l) => l.sku === sku && l.availableQty > 0 && Date.parse(l.expiryUtc) >= minExpiryMs)
    .sort((a, b) => Date.parse(a.expiryUtc) - Date.parse(b.expiryUtc));

  const totalEligible = eligible.reduce((sum, l) => sum + l.availableQty, 0);
  if (totalEligible < quantity) {
    throw new TradeProblemError(
      "ST-3007",
      422,
      "LOT_EXPIRED_OR_SHORT_DATED",
      `Insufficient FEFO shelf-life stock for ${sku} (${channel} requires >= ${minDays}d remaining; eligible ${totalEligible}, requested ${quantity}).`,
    );
  }

  let remaining = quantity;
  const allocations: Array<{ lotNo: string; quantity: number; expiryUtc: string }> = [];
  for (const lot of eligible) {
    if (remaining <= 0) break;
    const take = Math.min(lot.availableQty, remaining);
    lot.availableQty -= take;
    allocations.push({ lotNo: lot.lotNo, quantity: take, expiryUtc: lot.expiryUtc });
    remaining -= take;
  }
  return allocations;
}

export function verifyAndConsumeSerialsForPack(
  serialRegistry: SerialUnitRecord[],
  sku: string,
  quantity: number,
  providedSerials: string[] | undefined,
  orderId: string,
): string[] {
  const clean = (providedSerials ?? []).map((s) => s.trim().toUpperCase()).filter(Boolean);
  if (clean.length !== quantity) {
    throw new TradeProblemError(
      "ST-3005",
      422,
      "SERIAL_NUMBER_REQUIRED",
      `Serialized SKU ${sku} requires exactly ${quantity} unique serial number(s) at packing (received ${clean.length}).`,
    );
  }
  if (new Set(clean).size !== clean.length) {
    throw new TradeProblemError(
      "ST-3005",
      422,
      "SERIAL_NUMBER_REQUIRED",
      `Duplicate serial numbers submitted for ${sku} on order ${orderId}.`,
    );
  }

  const matched: SerialUnitRecord[] = [];
  for (const sn of clean) {
    const rec = serialRegistry.find((r) => r.serialNumber.toUpperCase() === sn && r.sku === sku);
    if (!rec || rec.status !== "IN_STOCK") {
      throw new TradeProblemError(
        "ST-3005",
        422,
        "SERIAL_NUMBER_REQUIRED",
        `Serial ${sn} is missing, wrong SKU, or not IN_STOCK for ${sku}.`,
      );
    }
    matched.push(rec);
  }

  for (const rec of matched) {
    rec.status = "SHIPPED";
    rec.orderId = orderId;
  }
  return clean;
}

export function verifyReturnedSerialForOrder(
  serialRegistry: SerialUnitRecord[],
  sku: string,
  orderId: string,
  returnedSerial: string | undefined,
): void {
  const clean = (returnedSerial ?? "").trim().toUpperCase();
  if (!clean) {
    throw new TradeProblemError(
      "ST-3005",
      422,
      "SERIAL_NUMBER_REQUIRED",
      `Returning serialized SKU ${sku} on order ${orderId} requires the original shipped serial number.`,
    );
  }
  const rec = serialRegistry.find(
    (r) =>
      r.serialNumber.toUpperCase() === clean &&
      r.sku === sku &&
      r.status === "SHIPPED" &&
      r.orderId === orderId,
  );
  if (!rec) {
    throw new TradeProblemError(
      "ST-3005",
      422,
      "SERIAL_NUMBER_REQUIRED",
      `Serial ${clean} was not shipped on order ${orderId} for SKU ${sku}.`,
    );
  }
}

const AIR_CARRIER_PATTERN = /(DHL_EXPRESS_MT|DHL EXPRESS|ROW_AIR|AIR_EXPRESS)/i;

export function assertHazmatCarrierAndBin(
  profile: ArticleWorkflowProfile,
  carrierCodeOrName?: string | null,
  targetBin?: string | null,
): void {
  if (!profile.hazmatUnCode) return;

  if (carrierCodeOrName && AIR_CARRIER_PATTERN.test(carrierCodeOrName)) {
    throw new TradeProblemError(
      "ST-3008",
      422,
      "HAZMAT_STORAGE_OR_CARRIER_FORBIDDEN",
      `Hazmat article (${profile.hazmatUnCode}) cannot ship via air carrier "${carrierCodeOrName}". Use EU_ROAD_FREIGHT or MT_LOCAL_COURIER.`,
    );
  }

  if (targetBin && profile.requiredBinPrefix && !targetBin.toUpperCase().startsWith(profile.requiredBinPrefix)) {
    throw new TradeProblemError(
      "ST-3008",
      422,
      "HAZMAT_STORAGE_OR_CARRIER_FORBIDDEN",
      `Hazmat article (${profile.hazmatUnCode}) must remain in segregated ${profile.requiredBinPrefix}* bin storage (received ${targetBin}).`,
    );
  }
}

export function assertCustomizationPackGate(
  profile: ArticleWorkflowProfile,
  customizationSpec?: string | null,
  customizationQcPassed?: boolean,
): void {
  if (!profile.requiresCustomizationQc) return;
  if (!customizationSpec?.trim() || !customizationQcPassed) {
    throw new TradeProblemError(
      "ST-3009",
      422,
      "CUSTOMIZATION_OR_BESPOKE_GATE",
      "Bespoke customized club kit requires player/team specification and completed embellishment QC before packing.",
    );
  }
}

const DEFECT_REASON_PATTERN = /(defect|misprint|broken|damaged|fault|warranty|wrong item)/i;

export function assertArticleRmaRequestAllowed(
  profile: ArticleWorkflowProfile,
  reason: string,
  serialRegistry?: SerialUnitRecord[],
  orderId?: string,
  sku?: string,
  serialNumber?: string,
): void {
  if (!profile.allowBuyerRemorseRma && !DEFECT_REASON_PATTERN.test(reason)) {
    throw new TradeProblemError(
      "ST-3009",
      422,
      "CUSTOMIZATION_OR_BESPOKE_GATE",
      `Bespoke customized items cannot be returned for non-defect buyer remorse (EU CRD Art. 16(c)). Reason: "${reason}".`,
    );
  }

  if (profile.requiresSerialTracking && serialRegistry && orderId && sku) {
    verifyReturnedSerialForOrder(serialRegistry, sku, orderId, serialNumber);
  }
}

export function assertArticleReturnGradeAllowed(
  profile: ArticleWorkflowProfile,
  grade: ReturnGrade,
  opts?: { hygieneSealIntact?: boolean },
): void {
  if (profile.requiresCustomizationQc && grade === "GRADE_A_RESTOCK") {
    throw new TradeProblemError(
      "ST-3009",
      422,
      "CUSTOMIZATION_OR_BESPOKE_GATE",
      "Bespoke customized club kits cannot be returned to GRADE_A_RESTOCK sellable stock.",
    );
  }

  if (profile.workflowType === "FEFO_EXPIRY_NUTRITION" && (grade === "GRADE_A_RESTOCK" || grade === "GRADE_B_REFURBISH")) {
    throw new TradeProblemError(
      "ST-3006",
      422,
      "HYGIENE_OR_FOOD_RESTOCK_FORBIDDEN",
      "Ingestible sports nutrition returns cannot be restocked or refurbished; route to GRADE_C_DEFECT_CLAIM or GRADE_D_WRITEOFF.",
    );
  }

  if (profile.hygieneSealRequiredForGradeA && grade === "GRADE_A_RESTOCK" && opts?.hygieneSealIntact !== true) {
    throw new TradeProblemError(
      "ST-3006",
      422,
      "HYGIENE_OR_FOOD_RESTOCK_FORBIDDEN",
      "Unsealed skin-contact hygiene apparel cannot return to GRADE_A_RESTOCK. Confirm hygieneSealIntact=true or grade GRADE_B_REFURBISH.",
    );
  }
}

export function buildArticleGradeDecision(
  profile: ArticleWorkflowProfile,
  rmaNumber: string,
  grade: ReturnGrade,
  quantity: number,
  unitLandedCostEur: string,
) {
  const unitCost = Money.parse(unitLandedCostEur);
  if (grade === "GRADE_A_RESTOCK") {
    return {
      rmaNumber,
      grade,
      restockToLedger: true,
      targetBin: profile.requiredBinPrefix ? `${profile.requiredBinPrefix}01` : "HF-A01-02",
      refurbishCostEur: "0.00",
      supplierClaimEur: "0.00",
      resaleDiscountPct: 0,
      summary: `Restock ${quantity} unit(s) of ${profile.label} to A-Stock sellable inventory.`,
    };
  }
  if (grade === "GRADE_B_REFURBISH") {
    const refurbCost = Money.parse(profile.refurbUnitCostEur).mulInt(quantity);
    return {
      rmaNumber,
      grade,
      restockToLedger: true,
      targetBin: "HF-B04-OUTLET",
      refurbishCostEur: refurbCost.toFixed2(),
      supplierClaimEur: "0.00",
      resaleDiscountPct: profile.refurbDiscountPct,
      summary: `Sanitize/refurbish ${quantity} unit(s) (${profile.label}) -> B-Stock Outlet at -${profile.refurbDiscountPct}% MSRP (cost EUR ${refurbCost.toFixed2()}).`,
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
      summary: `Quarantined ${quantity} defect unit(s) of ${profile.label}; vendor claim EUR ${claim.toFixed2()}.`,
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
    summary: `Write-off ${quantity} unit(s) of ${profile.label} to compliant disposal.`,
  };
}
