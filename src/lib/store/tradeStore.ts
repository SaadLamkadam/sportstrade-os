import {
  appendLedgerEvent,
  projectInventory,
  type LedgerEvent,
  type TradeRole,
  type VariantKeyMeta,
} from "@/lib/domain/inventoryLedger";
import {
  scoreSupplier,
  type SupplierScorecard,
} from "@/lib/domain/supplierScorecard";
import {
  computeContainerEtaRisk,
  type ContainerShipment,
} from "@/lib/domain/containerCustoms";
import {
  evaluateCreditExposure,
  type RetailerCreditAccount,
} from "@/lib/domain/b2bCreditPricing";
import {
  classifyAbcSlotting,
  buildSerpentineWave,
  type PickTask,
  type SlottingItem,
} from "@/lib/domain/wmsReturns";
import {
  appendAuditEntry,
  verifyAuditChain,
  type AuditEntry,
  type FeatureFlag,
  type TraceSpan,
} from "@/lib/domain/auditObservabilityFlags";
import {
  nowUtc,
  assertNonZeroIntDelta,
  assertPositiveDecimalString,
  assertPositiveIntQuantity,
  TradeProblemError,
} from "@/lib/domain/errors";
import { transitionOrderState, type OrderLifecycleEvent, type OrderLifecycleState } from "@/lib/domain/orderMachine";
import { buildSandboxLabel } from "@/lib/adapters/carrierAdapter";
import { evaluateShopOrderPolicy, type ShopChannelType } from "@/lib/domain/policyRulesEngine";
import {
  allocateFefoLot,
  assertArticleRmaRequestAllowed,
  assertCustomizationPackGate,
  assertHazmatCarrierAndBin,
  resolveArticleWorkflowProfile,
  verifyAndConsumeSerialsForPack,
  type FefoLotRecord,
  type SerialUnitRecord,
} from "@/lib/domain/articleWorkflows";

export interface ShopChannel {
  slug: string;
  name: string;
  channel: ShopChannelType;
  discountPct: number;
  vatRatePct: number;
  active: boolean;
  outletRefurbUnits: number;
  grossRevenueEur: number;
  realizedMarginEur: number;
  ordersCount: number;
  accentHex: string;
  tagline: string;
}

export interface OmnichannelOrderLine {
  sku: string;
  size: string;
  color: string;
  quantity: number;
  unitPriceEur: string;
  unitCostEur: string;
}

export interface OmnichannelOrder {
  id: string;
  shopSlug: string;
  shopName: string;
  channel: ShopChannelType;
  customerName: string;
  customerCode?: string;
  taxCode?: string;
  shippingAddress?: string;
  paymentStatus?: "UNPAID" | "PAID";
  pickedLineKeys?: string[];
  packedBoxCount?: number | null;
  packedWeightKg?: number | null;
  carrier?: string | null;
  trackingNo?: string | null;
  sscc18?: string | null;
  packedAtUtc?: string | null;
  shippedAtUtc?: string | null;
  paidAtUtc?: string | null;
  status: OrderLifecycleState;
  serialNumbers?: string[];
  allocatedLots?: Array<{ lotNo: string; quantity: number; expiryUtc: string }>;
  hazmatUnCode?: string | null;
  customizationSpec?: string | null;
  customizationQcPassed?: boolean;
  articleWorkflows?: string[];
  lines: OmnichannelOrderLine[];
  totalUnits: number;
  subtotalExVatEur: string;
  vatEur: string;
  totalIncVatEur: string;
  realizedMarginEur: string;
  pocketMarginPct: number;
  firedRules: string[];
  invoiceNo: string | null;
  createdAtUtc: string;
}

export interface PurchaseOrderLine {
  sku: string;
  size: string;
  color: string;
  quantity: number;
  unitFobEur: string;
}

export interface PurchaseOrder {
  id: string;
  supplierCode: string;
  containerNo: string | null;
  dockDoor: string;
  status: "ISSUED" | "IN_TRANSIT" | "RECEIVED";
  lines: PurchaseOrderLine[];
  totalFobEur: string;
  createdAtUtc: string;
}

export interface RmaRecord {
  id: string;
  orderId: string;
  sku: string;
  size: string;
  color: string;
  quantity: number;
  reason: string;
  status: "REQUESTED" | "RECEIVED" | "GRADED_CLOSED";
  grade?: "GRADE_A_RESTOCK" | "GRADE_B_REFURBISH" | "GRADE_C_DEFECT_CLAIM";
  creditNoteNo?: string | null;
  createdAtUtc: string;
}

export interface CustomerAccount {
  accountCode: string;
  name: string;
  segment: "B2B" | "CLUB" | "B2C";
  country: string;
  vatId: string;
  taxCode: "MT_VAT_18" | "EU_REVERSE_0";
  paymentTerms: "IMMEDIATE" | "NET_30" | "NET_60";
}

export interface B2BQuoteRecord {
  id: string;
  accountCode: string;
  sku: string;
  quantity: number;
  pocketPriceEur: string;
  pocketMarginPct: number;
  status: "AUTO_APPROVED" | "PENDING_APPROVAL" | "APPROVED_BY_ADMIN" | "HARD_FLOOR_REJECT";
  approvedByRole: string | null;
  approvalReason: string | null;
  createdAtUtc: string;
}

export interface TradeState {
  entityName: string;
  eori: string;
  hub: string;
  variants: VariantKeyMeta[];
  ledgerEvents: LedgerEvent[];
  suppliers: SupplierScorecard[];
  containers: ContainerShipment[];
  retailers: RetailerCreditAccount[];
  quotes: B2BQuoteRecord[];
  slottingItems: SlottingItem[];
  pickTasks: PickTask[];
  flags: FeatureFlag[];
  shops: ShopChannel[];
  orders: OmnichannelOrder[];
  purchaseOrders: PurchaseOrder[];
  rmas: RmaRecord[];
  customers: CustomerAccount[];
  serialUnits: SerialUnitRecord[];
  lotBatches: FefoLotRecord[];
  auditChain: AuditEntry[];
  traceSpans: TraceSpan[];
  metrics: {
    requestsTotal: number;
    idempotencyReplays: number;
    idempotencyConflicts: number;
    customsHolds: number;
    marginOverrides: number;
    fraudBlocks: number;
  };
}

function buildSeedState(): TradeState {
  const seedTime = "2026-12-23T08:00:00.000Z";

  const variants: VariantKeyMeta[] = [
    {
      sku: "RUN-CARB-01",
      title: "Velocity Carbon Road Shoe",
      category: "Footwear",
      hsCode: "6404.11.00",
      size: "EU 41",
      color: "Harbor Teal",
      warehouseBin: "HF-A01-01",
      abcZone: "A",
      unitLandedCostEur: "58.40",
      msrpExVatEur: "149.00",
      locationId: "LOC-HAL-FAR",
      ean13: "5350042100414",
      wholesaleListEur: "96.00",
      supplierCode: "SUP-CN-01",
      reorderPoint: 90,
      moq: 40,
    },
    {
      sku: "RUN-CARB-01",
      title: "Velocity Carbon Road Shoe",
      category: "Footwear",
      hsCode: "6404.11.00",
      size: "EU 42",
      color: "Harbor Teal",
      warehouseBin: "HF-A01-02",
      abcZone: "A",
      unitLandedCostEur: "58.40",
      msrpExVatEur: "149.00",
    },
    {
      sku: "RUN-CARB-01",
      title: "Velocity Carbon Road Shoe",
      category: "Footwear",
      hsCode: "6404.11.00",
      size: "EU 43",
      color: "Solar Clay",
      warehouseBin: "HF-B02-04",
      abcZone: "B",
      unitLandedCostEur: "58.40",
      msrpExVatEur: "149.00",
    },
    {
      sku: "PAD-PRO-09",
      title: "Mediterranean Carbon Padel Racket",
      category: "Padel",
      hsCode: "9506.51.00",
      size: "OS",
      color: "Petrol Slate",
      warehouseBin: "HF-A02-03",
      abcZone: "A",
      unitLandedCostEur: "64.20",
      msrpExVatEur: "189.00",
    },
    {
      sku: "TRI-WET-04",
      title: "Open-Water Triathlon Wetsuit",
      category: "Triathlon",
      hsCode: "6112.41.00",
      size: "M",
      color: "Deep Sea",
      warehouseBin: "HF-C05-01",
      abcZone: "C",
      unitLandedCostEur: "72.00",
      msrpExVatEur: "215.00",
    },
    {
      sku: "FBL-MTC-05",
      title: "Thermo-Bonded Match Football",
      category: "Football",
      hsCode: "9506.62.00",
      size: "Size 5",
      color: "White/Amber",
      warehouseBin: "HF-B03-02",
      abcZone: "B",
      unitLandedCostEur: "11.80",
      msrpExVatEur: "39.00",
      locationId: "LOC-HAL-FAR",
      ean13: "5350042100469",
      wholesaleListEur: "25.10",
      supplierCode: "SUP-PK-04",
      reorderPoint: 150,
      moq: 100,
    },
    { sku: "RUN-CARB-01", title: "Velocity Carbon Road Shoe", category: "Footwear", hsCode: "6404.11.00", size: "EU 40", color: "Harbor Teal", warehouseBin: "HF-A01-00", abcZone: "B", unitLandedCostEur: "58.40", msrpExVatEur: "149.00", locationId: "LOC-HAL-FAR", ean13: "5350042100407", wholesaleListEur: "96.00", supplierCode: "SUP-CN-01", reorderPoint: 60, moq: 40 },
    { sku: "RUN-CARB-01", title: "Velocity Carbon Road Shoe", category: "Footwear", hsCode: "6404.11.00", size: "EU 44", color: "Harbor Teal", warehouseBin: "HF-A01-04", abcZone: "B", unitLandedCostEur: "58.40", msrpExVatEur: "149.00", locationId: "LOC-HAL-FAR", ean13: "5350042100445", wholesaleListEur: "96.00", supplierCode: "SUP-CN-01", reorderPoint: 60, moq: 40 },
    { sku: "RUN-TRAIL-02", title: "Dingli Cliff Trail Shoe", category: "Footwear", hsCode: "6404.11.00", size: "EU 42", color: "Slate", warehouseBin: "SL-R01-02", abcZone: "A", unitLandedCostEur: "52.00", msrpExVatEur: "139.00", locationId: "LOC-SLIEMA-RET", ean13: "5350042100513", wholesaleListEur: "89.50", supplierCode: "SUP-CN-01", reorderPoint: 40, moq: 30 },
    { sku: "PAD-CTRL-11", title: "Valletta Control Padel Racket", category: "Padel", hsCode: "9506.51.00", size: "OS", color: "Cobalt", warehouseBin: "SL-R02-01", abcZone: "A", unitLandedCostEur: "54.00", msrpExVatEur: "159.00", locationId: "LOC-SLIEMA-RET", ean13: "5350042100520", wholesaleListEur: "102.00", supplierCode: "SUP-VN-03", reorderPoint: 30, moq: 20 },
    { sku: "TRI-WET-04", title: "Open-Water Triathlon Wetsuit", category: "Triathlon", hsCode: "6112.41.00", size: "L", color: "Deep Sea", warehouseBin: "HF-C05-02", abcZone: "C", unitLandedCostEur: "72.00", msrpExVatEur: "215.00", locationId: "LOC-HAL-FAR", ean13: "5350042100537", wholesaleListEur: "138.50", supplierCode: "SUP-PT-02", reorderPoint: 20, moq: 15 },
    { sku: "APP-COMP-07", title: "Mediterranean Compression Jersey", category: "Apparel", hsCode: "6110.30.00", size: "M", color: "Navy", warehouseBin: "SL-R03-04", abcZone: "B", unitLandedCostEur: "14.50", msrpExVatEur: "49.00", locationId: "LOC-SLIEMA-RET", ean13: "5350042100544", wholesaleListEur: "31.50", supplierCode: "SUP-PT-02", reorderPoint: 60, moq: 50 },
    { sku: "SWM-GOG-03", title: "Harbor Anti-Fog Swim Goggles", category: "Triathlon", hsCode: "9004.90.00", size: "OS", color: "Clear", warehouseBin: "HF-B04-01", abcZone: "B", unitLandedCostEur: "6.20", msrpExVatEur: "24.00", locationId: "LOC-HAL-FAR", ean13: "5350042100551", wholesaleListEur: "15.40", supplierCode: "SUP-PT-02", reorderPoint: 80, moq: 50 },
    { sku: "RUN-CARB-OUT", title: "Velocity Carbon (Refurb Grade B)", category: "Footwear", hsCode: "6404.11.00", size: "EU 41", color: "Harbor Teal", warehouseBin: "QA-O01-01", abcZone: "C", unitLandedCostEur: "58.40", msrpExVatEur: "111.75", locationId: "LOC-OUTLET-QA", ean13: "5350042100568", wholesaleListEur: "78.00", supplierCode: "SUP-CN-01", reorderPoint: 5, moq: 1 },
    { sku: "NUT-GEL-24", title: "Mediterranean Isotonic Race Gel 24-Pack", category: "Nutrition", hsCode: "2106.90.98", size: "24x60ml", color: "Citrus", warehouseBin: "HF-FEFO-01", abcZone: "A", unitLandedCostEur: "16.40", msrpExVatEur: "38.00", locationId: "LOC-HAL-FAR", ean13: "5350042100612", wholesaleListEur: "24.50", supplierCode: "SUP-PT-02", reorderPoint: 30, moq: 24, workflowType: "FEFO_EXPIRY_NUTRITION" },
    { sku: "CYC-CO2-16", title: "Aero 16g Threaded CO2 Inflator Box (UN 1013)", category: "Cycling Hazmat", hsCode: "2811.21.00", size: "Box-20", color: "Steel", warehouseBin: "HF-HZ-01", abcZone: "C", unitLandedCostEur: "12.50", msrpExVatEur: "34.00", locationId: "LOC-HAL-FAR", ean13: "5350042100629", wholesaleListEur: "21.80", supplierCode: "SUP-CN-01", reorderPoint: 20, moq: 10, workflowType: "HAZMAT_PRESSURIZED_LIION" },
    { sku: "KIT-VAL-26", title: "Valletta FC Custom Sublimated Match Kit", category: "Custom Teamwear", hsCode: "6109.10.00", size: "L", color: "Crimson/Gold", warehouseBin: "HF-CUST-01", abcZone: "B", unitLandedCostEur: "22.00", msrpExVatEur: "79.00", locationId: "LOC-HAL-FAR", ean13: "5350042100636", wholesaleListEur: "51.00", supplierCode: "SUP-PT-02", reorderPoint: 15, moq: 10, workflowType: "BESPOKE_CLUB_CUSTOMIZATION" },
  ];

  const ledgerEvents: LedgerEvent[] = [];
  const initStock: Array<[string, string, string, string, number, number, number]> = [
    ["RUN-CARB-01", "EU 41", "Harbor Teal", "HF-A01-01", 180, 24, 18],
    ["RUN-CARB-01", "EU 42", "Harbor Teal", "HF-A01-02", 240, 40, 32],
    ["RUN-CARB-01", "EU 43", "Solar Clay", "HF-B02-04", 120, 14, 10],
    ["PAD-PRO-09", "OS", "Petrol Slate", "HF-A02-03", 150, 20, 15],
    ["TRI-WET-04", "M", "Deep Sea", "HF-C05-01", 65, 10, 6],
    ["FBL-MTC-05", "Size 5", "White/Amber", "HF-B03-02", 420, 60, 40],
    ["RUN-CARB-01", "EU 40", "Harbor Teal", "HF-A01-00", 85, 5, 4],
    ["RUN-CARB-01", "EU 44", "Harbor Teal", "HF-A01-04", 90, 6, 4],
    ["RUN-TRAIL-02", "EU 42", "Slate", "SL-R01-02", 52, 4, 2],
    ["PAD-CTRL-11", "OS", "Cobalt", "SL-R02-01", 40, 3, 2],
    ["TRI-WET-04", "L", "Deep Sea", "HF-C05-02", 34, 2, 1],
    ["APP-COMP-07", "M", "Navy", "SL-R03-04", 140, 10, 6],
    ["SWM-GOG-03", "OS", "Clear", "HF-B04-01", 210, 12, 8],
    ["RUN-CARB-OUT", "EU 41", "Harbor Teal", "QA-O01-01", 14, 0, 0],
    ["NUT-GEL-24", "24x60ml", "Citrus", "HF-FEFO-01", 90, 6, 0],
    ["CYC-CO2-16", "Box-20", "Steel", "HF-HZ-01", 60, 4, 0],
    ["KIT-VAL-26", "L", "Crimson/Gold", "HF-CUST-01", 48, 4, 0],
  ];
  for (const [sku, size, color, bin, onHand, reserved, allocated] of initStock) {
    appendLedgerEvent(variants, ledgerEvents, {
      idempotencyKey: `seed-rcv-${sku}-${size}-${color}`,
      eventType: "CONTAINER_RECEIVED",
      sku,
      size,
      color,
      warehouseBin: bin,
      quantityDelta: onHand,
      reservedDelta: reserved,
      allocatedDelta: allocated,
      referenceId: "PO-MT-2026-001",
      actorRole: "warehouse",
      occurredAtUtc: seedTime,
    });
  }

  const suppliers: SupplierScorecard[] = [
    scoreSupplier({
      code: "SUP-CN-01",
      name: "Quanzhou Velocity Footwear Co [SYNTH]",
      country: "CN",
      primaryCategory: "Footwear",
      otifPct: 91.5,
      leadTimeMeanDays: 44,
      leadTimeStdDays: 4.8,
      defectRatePct: 1.4,
      complianceAccPct: 96.0,
    }),
    scoreSupplier({
      code: "SUP-PT-02",
      name: "Porto Technical Knitwear SA [SYNTH]",
      country: "PT (EU)",
      primaryCategory: "Triathlon",
      otifPct: 97.2,
      leadTimeMeanDays: 11,
      leadTimeStdDays: 1.2,
      defectRatePct: 0.5,
      complianceAccPct: 99.5,
    }),
    scoreSupplier({
      code: "SUP-VN-03",
      name: "Ho Chi Minh Composite Rackets [SYNTH]",
      country: "VN (FTA)",
      primaryCategory: "Padel",
      otifPct: 86.0,
      leadTimeMeanDays: 38,
      leadTimeStdDays: 6.5,
      defectRatePct: 2.1,
      complianceAccPct: 92.0,
    }),
    scoreSupplier({
      code: "SUP-PK-04",
      name: "Sialkot Match Stitch Ltd [SYNTH]",
      country: "PK (GSP+)",
      primaryCategory: "Football",
      otifPct: 79.0,
      leadTimeMeanDays: 49,
      leadTimeStdDays: 8.2,
      defectRatePct: 3.8,
      complianceAccPct: 84.0,
    }),
  ];

  const containers: ContainerShipment[] = [
    {
      containerNo: "MSCU8492014 [SYNTH]",
      vessel: "MSC Valletta Express",
      originPort: "CNXMN (Xiamen)",
      destinationPort: "MTMAR",
      routeFlag: "RED_SEA_CAPE_REROUTE",
      etaUtc: "2027-01-08T06:00:00.000Z",
      dwellHours: 54,
      weatherStrikeAlert: true,
      openB2BReservationsImpacted: 142,
      customsCleared: false,
      documents: [
        { code: "CI", label: "Commercial Invoice", required: true, verified: true, reference: "CI-2026-8841" },
        { code: "PL", label: "Packing List", required: true, verified: true, reference: "PL-2026-8841" },
        { code: "BL", label: "Bill of Lading", required: true, verified: true, reference: "MSCU-BL-9910" },
        { code: "TARIC", label: "HS TARIC Classification", required: true, verified: true, reference: "6404.11.00" },
        { code: "EUR1", label: "Certificate of Origin / EUR.1", required: true, verified: false, reference: "PENDING" },
        { code: "SAD", label: "Malta SAD Import Entry", required: true, verified: false, reference: "DRAFT" },
      ],
    },
    {
      containerNo: "CMAU5519082 [SYNTH]",
      vessel: "Med Feeder Solis",
      originPort: "PTLEI (Leixoes)",
      destinationPort: "MTMAR",
      routeFlag: "MED_FEEDER_DIRECT",
      etaUtc: "2026-12-27T14:00:00.000Z",
      dwellHours: 18,
      weatherStrikeAlert: false,
      openB2BReservationsImpacted: 28,
      customsCleared: false,
      documents: [
        { code: "CI", label: "Commercial Invoice", required: true, verified: true, reference: "CI-PT-402" },
        { code: "PL", label: "Packing List", required: true, verified: true, reference: "PL-PT-402" },
        { code: "BL", label: "Sea Waybill", required: true, verified: true, reference: "CMA-SW-402" },
        { code: "TARIC", label: "HS TARIC Classification", required: true, verified: true, reference: "6112.41.00" },
        { code: "EUR1", label: "EU Origin Statement", required: true, verified: true, reference: "EU-PT-2026" },
        { code: "SAD", label: "T2L EU Transit Declaration", required: true, verified: true, reference: "T2L-MT-908" },
      ],
    },
  ];

  const retailers: RetailerCreditAccount[] = [
    {
      accountCode: "RET-MT-01",
      name: "Sliema Pro Sports Ltd [SYNTH]",
      country: "MT",
      creditLimitEur: "65000.00",
      arCurrentEur: "18400.00",
      ar1to30Eur: "6200.00",
      ar31to60Eur: "0.00",
      ar61to90Eur: "0.00",
      ar90PlusEur: "0.00",
      pendingAllocationsEur: "9400.00",
      paymentScore: 94,
    },
    {
      accountCode: "RET-IT-02",
      name: "Catania Padel Club Retail [SYNTH]",
      country: "IT",
      creditLimitEur: "45000.00",
      arCurrentEur: "12000.00",
      ar1to30Eur: "11000.00",
      ar31to60Eur: "8500.00",
      ar61to90Eur: "4200.00",
      ar90PlusEur: "0.00",
      pendingAllocationsEur: "3800.00",
      paymentScore: 68,
    },
    {
      accountCode: "RET-MT-03",
      name: "Gozo Trail & Swim Co [SYNTH]",
      country: "MT",
      creditLimitEur: "25000.00",
      arCurrentEur: "4100.00",
      ar1to30Eur: "1200.00",
      ar31to60Eur: "0.00",
      ar61to90Eur: "0.00",
      ar90PlusEur: "0.00",
      pendingAllocationsEur: "2200.00",
      paymentScore: 89,
    },
  ];

  const quotes: B2BQuoteRecord[] = [
    {
      id: "QT-2026-101",
      accountCode: "RET-MT-01",
      sku: "RUN-CARB-01",
      quantity: 40,
      pocketPriceEur: "77.50",
      pocketMarginPct: 24.65,
      status: "PENDING_APPROVAL",
      approvedByRole: null,
      approvalReason: null,
      createdAtUtc: "2026-12-23T09:14:00.000Z",
    },
    {
      id: "QT-2026-100",
      accountCode: "RET-MT-03",
      sku: "PAD-PRO-09",
      quantity: 25,
      pocketPriceEur: "87.20",
      pocketMarginPct: 26.38,
      status: "APPROVED_BY_ADMIN",
      approvedByRole: "admin",
      approvalReason: "Q1 Gozo club sponsorship package",
      createdAtUtc: "2026-12-22T15:40:00.000Z",
    },
    {
      id: "QT-2026-099",
      accountCode: "RET-MT-01",
      sku: "FBL-MTC-05",
      quantity: 120,
      pocketPriceEur: "17.15",
      pocketMarginPct: 31.2,
      status: "AUTO_APPROVED",
      approvedByRole: null,
      approvalReason: null,
      createdAtUtc: "2026-12-21T11:05:00.000Z",
    },
  ];

  const slottingItems: SlottingItem[] = [
    { sku: "RUN-CARB-01", size: "EU 42", color: "Harbor Teal", currentBin: "HF-A01-02", currentZone: "A", monthlyPicks: 410, unitCubeM3: 0.011 },
    { sku: "RUN-CARB-01", size: "EU 41", color: "Harbor Teal", currentBin: "HF-A01-01", currentZone: "A", monthlyPicks: 330, unitCubeM3: 0.011 },
    { sku: "FBL-MTC-05", size: "Size 5", color: "White/Amber", currentBin: "HF-B03-02", currentZone: "B", monthlyPicks: 390, unitCubeM3: 0.009 },
    { sku: "PAD-PRO-09", size: "OS", color: "Petrol Slate", currentBin: "HF-A02-03", currentZone: "A", monthlyPicks: 220, unitCubeM3: 0.015 },
    { sku: "RUN-CARB-01", size: "EU 43", color: "Solar Clay", currentBin: "HF-B02-04", currentZone: "B", monthlyPicks: 140, unitCubeM3: 0.011 },
    { sku: "TRI-WET-04", size: "M", color: "Deep Sea", currentBin: "HF-C05-01", currentZone: "C", monthlyPicks: 42, unitCubeM3: 0.022 },
  ];

  const pickTasks: PickTask[] = [
    { orderId: "ORD-B2B-901", sku: "RUN-CARB-01", size: "EU 42", color: "Harbor Teal", qty: 12, warehouseBin: "HF-A01-02", zone: "A", aisle: 1, bay: 2 },
    { orderId: "ORD-B2C-412", sku: "PAD-PRO-09", size: "OS", color: "Petrol Slate", qty: 1, warehouseBin: "HF-A02-03", zone: "A", aisle: 2, bay: 3 },
    { orderId: "ORD-B2B-902", sku: "FBL-MTC-05", size: "Size 5", color: "White/Amber", qty: 20, warehouseBin: "HF-B03-02", zone: "B", aisle: 3, bay: 2 },
    { orderId: "ORD-B2C-415", sku: "RUN-CARB-01", size: "EU 41", color: "Harbor Teal", qty: 2, warehouseBin: "HF-A01-01", zone: "A", aisle: 1, bay: 1 },
    { orderId: "ORD-B2B-903", sku: "TRI-WET-04", size: "M", color: "Deep Sea", qty: 4, warehouseBin: "HF-C05-01", zone: "C", aisle: 5, bay: 1 },
  ];

  const flags: FeatureFlag[] = [
    {
      key: "cape_good_hope_eta_buffer",
      description: "Apply +14d Cape reroute lead-time buffer to Red Sea containers",
      enabled: true,
      rolloutPct: 100,
      targetRoles: ["admin", "buyer"],
      updatedAtUtc: seedTime,
    },
    {
      key: "strict_margin_guardrail_v2",
      description: "Raise B2B target pocket margin floor from 28% to 30% (hard floor 20%)",
      enabled: false,
      rolloutPct: 100,
      targetRoles: ["admin", "retailer"],
      updatedAtUtc: seedTime,
    },
    {
      key: "b2c_size_sweep_fraud_shield",
      description: "Flag B2C carts purchasing 4+ distinct footwear sizes for resale risk",
      enabled: true,
      rolloutPct: 100,
      targetRoles: ["admin", "retailer"],
      updatedAtUtc: seedTime,
    },
    {
      key: "auto_abc_reslotting",
      description: "Surface automatic Hal Far Zone A/B/C reslotting tasks on wave close",
      enabled: true,
      rolloutPct: 50,
      targetRoles: ["admin", "warehouse"],
      updatedAtUtc: seedTime,
    },
  ];

  const auditChain: AuditEntry[] = [];
  appendAuditEntry(
    auditChain,
    "system",
    "SEED_INITIALIZED",
    "VALLETTA-ATHLETIC-SYNTH",
    { eori: "MT99204100SYNTH", variants: variants.length, containers: containers.length },
    "2026-12-21T08:00:00.000Z",
  );
  appendAuditEntry(
    auditChain,
    "buyer",
    "CONTAINER_MANIFEST_LODGED",
    "MSCU8492014 [SYNTH]",
    { origin: "CNXMN", port: "MTMAR", route: "RED_SEA_CAPE_REROUTE" },
    "2026-12-21T10:15:00.000Z",
  );
  appendAuditEntry(
    auditChain,
    "buyer",
    "TARIC_DUTY_ASSESSED",
    "6404.11.00",
    { thirdCountryRate: "16.90%", maltaVatRate: "18.00%" },
    "2026-12-22T09:30:00.000Z",
  );
  appendAuditEntry(
    auditChain,
    "system",
    "CREDIT_HOLD_TRIGGERED",
    "RET-IT-02",
    { overdue60dPlusEur: "4200.00", reason: "OVERDUE_60D_HOLD" },
    "2026-12-22T14:20:00.000Z",
  );
  appendAuditEntry(
    auditChain,
    "retailer",
    "B2B_QUOTE_FLAGGED",
    "QT-2026-101",
    { pocketMarginPct: 24.65, targetMarginPct: 28.0 },
    "2026-12-23T09:14:00.000Z",
  );
  appendAuditEntry(
    auditChain,
    "warehouse",
    "WMS_WAVE_STAGED",
    "WAVE-HF-2026-12A",
    { lines: pickTasks.length, travelReductionPct: 42.2 },
    "2026-12-23T11:00:00.000Z",
  );

  const shops: ShopChannel[] = [
    {
      slug: "malta-athletics",
      name: "Malta Athletics Flagship",
      channel: "B2C_WEB",
      discountPct: 0,
      vatRatePct: 18,
      active: true,
      outletRefurbUnits: 0,
      grossRevenueEur: 14900,
      realizedMarginEur: 8940,
      ordersCount: 42,
      accentHex: "#1d4ed8",
      tagline: "Public online sports store with Malta 18% VAT.",
    },
    {
      slug: "valletta-fc-club",
      name: "Valletta FC Club Shop",
      channel: "CLUB_MICROSHOP",
      discountPct: 15,
      vatRatePct: 18,
      active: true,
      outletRefurbUnits: 0,
      grossRevenueEur: 6820,
      realizedMarginEur: 3110,
      ordersCount: 28,
      accentHex: "#0f766e",
      tagline: "Team micro-shop with 15% club member savings.",
    },
    {
      slug: "hal-far-outlet",
      name: "Hal Far Outlet & POS",
      channel: "OUTLET_POS",
      discountPct: 25,
      vatRatePct: 18,
      active: true,
      outletRefurbUnits: 14,
      grossRevenueEur: 3940,
      realizedMarginEur: 1420,
      ordersCount: 19,
      accentHex: "#b45309",
      tagline: "Open-box Grade B returns and clearance counter.",
    },
    {
      slug: "med-b2b-portal",
      name: "Mediterranean B2B Portal",
      channel: "B2B_PORTAL",
      discountPct: 32,
      vatRatePct: 0,
      active: true,
      outletRefurbUnits: 0,
      grossRevenueEur: 28400,
      realizedMarginEur: 9650,
      ordersCount: 12,
      accentHex: "#0f2744",
      tagline: "Wholesale dealer ordering with credit limit gates.",
    },
  ];

  const orders: OmnichannelOrder[] = [
    {
      id: "OMN-2026-401",
      shopSlug: "malta-athletics",
      shopName: "Malta Athletics Flagship",
      channel: "B2C_WEB",
      customerName: "Sliema Runner Club",
      customerCode: "CLB-MT-05",
      taxCode: "MT_VAT_18",
      shippingAddress: "14 Tower Road, Sliema SLM 1600, Malta",
      paymentStatus: "UNPAID",
      pickedLineKeys: [],
      status: "CONFIRMED",
      lines: [{ sku: "RUN-CARB-01", size: "EU 42", color: "Harbor Teal", quantity: 2, unitPriceEur: "149.00", unitCostEur: "58.40" }],
      totalUnits: 2,
      subtotalExVatEur: "298.00",
      vatEur: "53.64",
      totalIncVatEur: "351.64",
      realizedMarginEur: "181.20",
      pocketMarginPct: 60.8,
      firedRules: [],
      invoiceNo: null,
      createdAtUtc: "2026-12-23T09:05:00.000Z",
    },
    {
      id: "OMN-2026-402",
      shopSlug: "valletta-fc-club",
      shopName: "Valletta FC Club Shop",
      channel: "CLUB_MICROSHOP",
      customerName: "Valletta U19 Squad",
      customerCode: "CLB-MT-05",
      taxCode: "MT_VAT_18",
      shippingAddress: "48 Republic Street, Valletta VLT 1112, Malta",
      paymentStatus: "UNPAID",
      pickedLineKeys: [],
      status: "PICKING",
      lines: [{ sku: "FBL-MTC-05", size: "Size 5", color: "White/Amber", quantity: 10, unitPriceEur: "33.15", unitCostEur: "11.80" }],
      totalUnits: 10,
      subtotalExVatEur: "331.50",
      vatEur: "59.67",
      totalIncVatEur: "391.17",
      realizedMarginEur: "213.50",
      pocketMarginPct: 64.4,
      firedRules: [],
      invoiceNo: null,
      createdAtUtc: "2026-12-23T09:45:00.000Z",
    },
    {
      id: "OMN-2026-403",
      shopSlug: "med-b2b-portal",
      shopName: "Mediterranean B2B Portal",
      channel: "B2B_PORTAL",
      customerName: "Catania Padel Club",
      customerCode: "RET-IT-02",
      taxCode: "EU_REVERSE_0",
      shippingAddress: "Via Etnea 120, 95131 Catania CT, Italy",
      paymentStatus: "UNPAID",
      pickedLineKeys: [],
      status: "HOLD_REVIEW",
      lines: [{ sku: "PAD-PRO-09", size: "OS", color: "Petrol Slate", quantity: 8, unitPriceEur: "128.52", unitCostEur: "64.20" }],
      totalUnits: 8,
      subtotalExVatEur: "1028.16",
      vatEur: "0.00",
      totalIncVatEur: "1028.16",
      realizedMarginEur: "514.56",
      pocketMarginPct: 50.0,
      firedRules: ["b2b-overdue-credit-hold"],
      invoiceNo: null,
      createdAtUtc: "2026-12-23T10:15:00.000Z",
    },
    {
      id: "OMN-2026-404",
      shopSlug: "hal-far-outlet",
      shopName: "Hal Far Outlet & POS",
      channel: "OUTLET_POS",
      customerName: "Walk-In Counter #14",
      customerCode: "B2C-MT-06",
      taxCode: "MT_VAT_18",
      shippingAddress: "Hal Far Industrial Estate, Birzebbuga BBG 3000, Malta",
      paymentStatus: "UNPAID",
      pickedLineKeys: ["RUN-CARB-01|EU 41|Harbor Teal"],
      packedBoxCount: 1,
      packedWeightKg: 1.4,
      carrier: "MaltaPost Express",
      trackingNo: "MTP-884041",
      sscc18: "053500420000004041",
      packedAtUtc: "2026-12-22T14:10:00.000Z",
      shippedAtUtc: "2026-12-22T15:30:00.000Z",
      status: "INVOICED",
      lines: [{ sku: "RUN-CARB-01", size: "EU 41", color: "Harbor Teal", quantity: 1, unitPriceEur: "111.75", unitCostEur: "58.40" }],
      totalUnits: 1,
      subtotalExVatEur: "111.75",
      vatEur: "20.12",
      totalIncVatEur: "131.87",
      realizedMarginEur: "53.35",
      pocketMarginPct: 47.7,
      firedRules: [],
      invoiceNo: "INV-MT-2026-1001",
      createdAtUtc: "2026-12-22T16:40:00.000Z",
    },
    {
      id: "OMN-2026-405",
      shopSlug: "malta-athletics",
      shopName: "Malta Athletics Flagship",
      channel: "B2C_WEB",
      customerName: "Sliema Pro Sports",
      customerCode: "RET-MT-01",
      taxCode: "MT_VAT_18",
      shippingAddress: "22 The Strand, Sliema SLM 1022, Malta",
      paymentStatus: "UNPAID",
      pickedLineKeys: ["PAD-PRO-09|OS|Petrol Slate"],
      packedBoxCount: 1,
      packedWeightKg: 1.8,
      carrier: "DHL Express MT",
      trackingNo: "DHL-MT-992014",
      sscc18: "053500420000004058",
      packedAtUtc: "2026-12-23T07:20:00.000Z",
      shippedAtUtc: "2026-12-23T08:05:00.000Z",
      status: "SHIPPED",
      serialNumbers: ["SN-PAD09-000101", "SN-PAD09-000102"],
      lines: [{ sku: "PAD-PRO-09", size: "OS", color: "Petrol Slate", quantity: 2, unitPriceEur: "189.00", unitCostEur: "64.20" }],
      totalUnits: 2,
      subtotalExVatEur: "378.00",
      vatEur: "68.04",
      totalIncVatEur: "446.04",
      realizedMarginEur: "249.60",
      pocketMarginPct: 66.0,
      firedRules: [],
      invoiceNo: null,
      createdAtUtc: "2026-12-23T07:00:00.000Z",
    },
    {
      id: "OMN-2026-406",
      shopSlug: "valletta-fc-club",
      shopName: "Valletta FC Club Shop",
      channel: "CLUB_MICROSHOP",
      customerName: "Gozo Trail & Swim Co",
      customerCode: "RET-MT-03",
      taxCode: "MT_VAT_18",
      shippingAddress: "9 Republic Street, Victoria VCT 1012, Gozo",
      paymentStatus: "PAID",
      pickedLineKeys: ["FBL-MTC-05|Size 5|White/Amber"],
      packedBoxCount: 2,
      packedWeightKg: 4.5,
      carrier: "DHL Express MT",
      trackingNo: "DHL-MT-883901",
      sscc18: "053500420000004065",
      packedAtUtc: "2026-12-21T10:15:00.000Z",
      shippedAtUtc: "2026-12-21T12:00:00.000Z",
      paidAtUtc: "2026-12-22T09:00:00.000Z",
      status: "PAID",
      lines: [{ sku: "FBL-MTC-05", size: "Size 5", color: "White/Amber", quantity: 6, unitPriceEur: "33.15", unitCostEur: "11.80" }],
      totalUnits: 6,
      subtotalExVatEur: "198.90",
      vatEur: "35.80",
      totalIncVatEur: "234.70",
      realizedMarginEur: "128.10",
      pocketMarginPct: 64.4,
      firedRules: [],
      invoiceNo: "INV-MT-2026-1000",
      createdAtUtc: "2026-12-21T09:30:00.000Z",
    },
  ];

  const purchaseOrders: PurchaseOrder[] = [
    {
      id: "PO-MT-2026-101",
      supplierCode: "SUP-CN-01",
      containerNo: "MSCU8492014 [SYNTH]",
      dockDoor: "DOCK-HF-01",
      status: "IN_TRANSIT",
      lines: [
        { sku: "RUN-CARB-01", size: "EU 42", color: "Harbor Teal", quantity: 60, unitFobEur: "38.89" },
        { sku: "FBL-MTC-05", size: "Size 5", color: "White/Amber", quantity: 100, unitFobEur: "9.07" },
      ],
      totalFobEur: "3240.40",
      createdAtUtc: "2026-12-10T08:00:00.000Z",
    },
    {
      id: "PO-MT-2026-102",
      supplierCode: "SUP-PT-02",
      containerNo: "CMAU5519082 [SYNTH]",
      dockDoor: "DOCK-HF-02",
      status: "IN_TRANSIT",
      lines: [
        { sku: "TRI-WET-04", size: "M", color: "Deep Sea", quantity: 25, unitFobEur: "60.00" },
        { sku: "APP-COMP-07", size: "M", color: "Navy", quantity: 50, unitFobEur: "11.20" },
      ],
      totalFobEur: "2060.00",
      createdAtUtc: "2026-12-15T10:30:00.000Z",
    },
    {
      id: "PO-MT-2026-103",
      supplierCode: "SUP-VN-03",
      containerNo: null,
      dockDoor: "DOCK-HF-03",
      status: "ISSUED",
      lines: [
        { sku: "PAD-PRO-09", size: "OS", color: "Petrol Slate", quantity: 40, unitFobEur: "50.00" },
      ],
      totalFobEur: "2000.00",
      createdAtUtc: "2026-12-20T14:00:00.000Z",
    },
  ];

  const rmas: RmaRecord[] = [
    { id: "RMA-2026-801", orderId: "OMN-2026-404", sku: "RUN-CARB-01", size: "EU 41", color: "Harbor Teal", quantity: 1, reason: "Open box size exchange", status: "RECEIVED", createdAtUtc: "2026-12-23T11:00:00.000Z" },
    { id: "RMA-2026-802", orderId: "OMN-2026-405", sku: "PAD-PRO-09", size: "OS", color: "Petrol Slate", quantity: 1, reason: "Cosmetic paint chip", status: "REQUESTED", createdAtUtc: "2026-12-23T12:15:00.000Z" },
    { id: "RMA-2026-800", orderId: "OMN-2026-406", sku: "FBL-MTC-05", size: "Size 5", color: "White/Amber", quantity: 1, reason: "Duplicate club order", status: "GRADED_CLOSED", grade: "GRADE_A_RESTOCK", creditNoteNo: "CN-MT-2026-300", createdAtUtc: "2026-12-22T09:00:00.000Z" },
  ];

  const customers: CustomerAccount[] = [
    { accountCode: "RET-MT-01", name: "Sliema Pro Sports Ltd", segment: "B2B", country: "MT", vatId: "MT12345678SYNTH", taxCode: "MT_VAT_18", paymentTerms: "NET_30" },
    { accountCode: "RET-IT-02", name: "Catania Padel Club SRL", segment: "B2B", country: "IT", vatId: "IT99887766SYNTH", taxCode: "EU_REVERSE_0", paymentTerms: "NET_60" },
    { accountCode: "RET-MT-03", name: "Gozo Trail & Swim Co", segment: "B2B", country: "MT", vatId: "MT55443322SYNTH", taxCode: "MT_VAT_18", paymentTerms: "NET_30" },
    { accountCode: "RET-GR-04", name: "Athens Aegean Runners SA", segment: "B2B", country: "GR", vatId: "EL44332211SYNTH", taxCode: "EU_REVERSE_0", paymentTerms: "NET_30" },
    { accountCode: "CLB-MT-05", name: "Valletta FC Youth Academy", segment: "CLUB", country: "MT", vatId: "MT77665544SYNTH", taxCode: "MT_VAT_18", paymentTerms: "IMMEDIATE" },
    { accountCode: "B2C-MT-06", name: "Malta Direct Web Shoppers", segment: "B2C", country: "MT", vatId: "MT-CONSUMER", taxCode: "MT_VAT_18", paymentTerms: "IMMEDIATE" },
  ];

  return {
    entityName: "Valletta Athletic Imports Ltd [SYNTHETIC]",
    eori: "MT99204100SYNTH",
    hub: "Marsaxlokk Freeport (MTMAR) -> Hal Far Distribution Centre",
    variants,
    ledgerEvents,
    suppliers,
    containers,
    retailers,
    quotes,
    slottingItems,
    pickTasks,
    flags,
    shops,
    orders,
    purchaseOrders,
    rmas,
    customers,
    serialUnits: [
      { serialNumber: "SN-PAD09-000101", sku: "PAD-PRO-09", status: "SHIPPED", orderId: "OMN-2026-405", registeredAtUtc: seedTime },
      { serialNumber: "SN-PAD09-000102", sku: "PAD-PRO-09", status: "SHIPPED", orderId: "OMN-2026-405", registeredAtUtc: seedTime },
      { serialNumber: "SN-PAD09-000103", sku: "PAD-PRO-09", status: "IN_STOCK", orderId: null, registeredAtUtc: seedTime },
      { serialNumber: "SN-PAD09-000104", sku: "PAD-PRO-09", status: "IN_STOCK", orderId: null, registeredAtUtc: seedTime },
      { serialNumber: "SN-PAD09-000105", sku: "PAD-PRO-09", status: "IN_STOCK", orderId: null, registeredAtUtc: seedTime },
      { serialNumber: "SN-PAD09-000106", sku: "PAD-PRO-09", status: "IN_STOCK", orderId: null, registeredAtUtc: seedTime },
      { serialNumber: "SN-PAD09-000107", sku: "PAD-PRO-09", status: "IN_STOCK", orderId: null, registeredAtUtc: seedTime },
      { serialNumber: "SN-PAD09-000108", sku: "PAD-PRO-09", status: "IN_STOCK", orderId: null, registeredAtUtc: seedTime },
      { serialNumber: "SN-PAD11-000201", sku: "PAD-CTRL-11", status: "IN_STOCK", orderId: null, registeredAtUtc: seedTime },
      { serialNumber: "SN-PAD11-000202", sku: "PAD-CTRL-11", status: "IN_STOCK", orderId: null, registeredAtUtc: seedTime },
      { serialNumber: "SN-PAD11-000203", sku: "PAD-CTRL-11", status: "IN_STOCK", orderId: null, registeredAtUtc: seedTime },
      { serialNumber: "SN-PAD11-000204", sku: "PAD-CTRL-11", status: "IN_STOCK", orderId: null, registeredAtUtc: seedTime },
    ],
    lotBatches: [
      { lotNo: "LOT-NUT-2026-EXPIRED", sku: "NUT-GEL-24", expiryUtc: "2026-11-15T00:00:00.000Z", availableQty: 6, receivedAtUtc: seedTime },
      { lotNo: "LOT-NUT-2026-SHORT", sku: "NUT-GEL-24", expiryUtc: "2027-01-07T00:00:00.000Z", availableQty: 18, receivedAtUtc: seedTime },
      { lotNo: "LOT-NUT-2027-FRESH", sku: "NUT-GEL-24", expiryUtc: "2027-09-30T00:00:00.000Z", availableQty: 60, receivedAtUtc: seedTime },
    ],
    auditChain,
    traceSpans: [],
    metrics: {
      requestsTotal: 0,
      idempotencyReplays: 0,
      idempotencyConflicts: 0,
      customsHolds: 0,
      marginOverrides: 0,
      fraudBlocks: 0,
    },
  };
}

const globalForTrade = globalThis as unknown as {
  __sportstradeState?: TradeState;
  __sportstradeUndoStack?: Array<{ label: string; snapshotJson: string }>;
};

export function pushUndoCheckpoint(label: string) {
  if (!globalForTrade.__sportstradeUndoStack) {
    globalForTrade.__sportstradeUndoStack = [];
  }
  const s = getTradeState();
  globalForTrade.__sportstradeUndoStack.push({
    label,
    snapshotJson: JSON.stringify(s),
  });
  if (globalForTrade.__sportstradeUndoStack.length > 15) {
    globalForTrade.__sportstradeUndoStack.shift();
  }
}

export function restoreLastCheckpoint(actorRole: string): { restored: boolean; label: string | null } {
  const stack = globalForTrade.__sportstradeUndoStack ?? [];
  const last = stack.pop();
  if (!last) return { restored: false, label: null };
  const parsed = JSON.parse(last.snapshotJson) as TradeState;
  globalForTrade.__sportstradeState = parsed;
  appendAuditEntry(parsed.auditChain, actorRole, "UNDO_RESTORED", "CHECKPOINT", { restoredLabel: last.label }, nowUtc());
  return { restored: true, label: last.label };
}

export function getTradeState(): TradeState {
  if (!globalForTrade.__sportstradeState) {
    globalForTrade.__sportstradeState = buildSeedState();
  }
  return globalForTrade.__sportstradeState;
}

export function buildPublicSnapshot(viewerRole: TradeRole = "admin") {
  const s = getTradeState();
  const isRetailer = viewerRole === "retailer";
  const projections = projectInventory(s.variants, s.ledgerEvents).map((p) =>
    isRetailer ? { ...p, unitLandedCostEur: "REDACTED" } : p,
  );
  const applyCape = s.flags.find((f) => f.key === "cape_good_hope_eta_buffer")?.enabled ?? true;
  const containers = s.containers.map((c) => ({
    ...c,
    risk: computeContainerEtaRisk(c, applyCape),
  }));
  const creditExposure = s.retailers.map((r) => ({
    ...r,
    exposure: evaluateCreditExposure(r),
  }));
  const slotting = classifyAbcSlotting(s.slottingItems);
  const wavePreview = buildSerpentineWave("WAVE-HF-2026-12A", s.pickTasks);
  const auditHealth = verifyAuditChain(s.auditChain);

  const totalOnHand = projections.reduce((acc, p) => acc + p.onHand, 0);
  const totalAvailable = projections.reduce((acc, p) => acc + p.available, 0);
  const openCreditHolds = creditExposure.filter((c) => c.exposure.onHold).length;

  return {
    timestampUtc: nowUtc(),
    entityName: s.entityName,
    eori: s.eori,
    hub: s.hub,
    kpis: {
      totalOnHand,
      totalAvailable,
      activeContainers: containers.length,
      openCreditHolds,
      pendingQuoteApprovals: s.quotes.filter((q) => q.status === "PENDING_APPROVAL").length,
      misSlottedSkus: slotting.filter((x) => x.misSlotted).length,
      auditChainValid: auditHealth.valid,
      auditChainLength: auditHealth.length,
      auditHeadHash: auditHealth.headHash,
    },
    inventory: projections,
    suppliers: s.suppliers,
    containers,
    retailers: creditExposure,
    quotes: isRetailer ? s.quotes.map((q) => ({ ...q, pocketMarginPct: 0 })) : s.quotes,
    slotting,
    wavePreview,
    flags: s.flags,
    shops: isRetailer ? s.shops.map((sh) => ({ ...sh, realizedMarginEur: 0 })) : s.shops,
    orders: isRetailer
      ? s.orders.map((o) => ({
          ...o,
          realizedMarginEur: "REDACTED",
          pocketMarginPct: 0,
          lines: o.lines.map((l) => ({ ...l, unitCostEur: "REDACTED" })),
        }))
      : s.orders,
    purchaseOrders: s.purchaseOrders,
    rmas: s.rmas,
    customers: s.customers,
    undoAvailable: (globalForTrade.__sportstradeUndoStack?.length ?? 0) > 0,
    undoLastLabel:
      globalForTrade.__sportstradeUndoStack && globalForTrade.__sportstradeUndoStack.length > 0
        ? globalForTrade.__sportstradeUndoStack[globalForTrade.__sportstradeUndoStack.length - 1].label
        : null,
    auditRecent: s.auditChain.slice().reverse(),
    traceSpans: s.traceSpans.slice(-10).reverse(),
    metrics: s.metrics,
  };
}

function findVariantCaseInsensitive(
  variants: VariantKeyMeta[],
  sku: string,
  size: string,
  color: string,
): VariantKeyMeta | undefined {
  const s = sku.trim().toUpperCase();
  const sz = size.trim().toUpperCase();
  const c = color.trim().toLowerCase();
  return variants.find(
    (v) =>
      v.sku.trim().toUpperCase() === s &&
      v.size.trim().toUpperCase() === sz &&
      v.color.trim().toLowerCase() === c,
  );
}

export function upsertInventoryVariant(
  actorRole: string,
  payload: {
    sku: string;
    title: string;
    category: string;
    hsCode?: string;
    size: string;
    color: string;
    warehouseBin: string;
    abcZone: "A" | "B" | "C";
    unitLandedCostEur?: string;
    msrpExVatEur: string;
    onHand?: number;
    onHandDelta?: number;
  },
  mode: "create" | "edit" = "create",
) {
  const s = getTradeState();
  const sku = payload.sku.trim().toUpperCase();
  const size = payload.size.trim();
  const color = payload.color.trim();
  const title = payload.title.trim();
  const warehouseBin = payload.warehouseBin.trim();

  if (sku.length < 3 || !/^[A-Z0-9-]+$/.test(sku)) {
    throw new TradeProblemError(
      "ST-4002",
      422,
      "VALIDATION_FAILED",
      `SKU "${sku}" must be at least 3 characters using letters, numbers, or hyphens.`,
    );
  }
  if (size.length < 1 || color.length < 2 || warehouseBin.length < 3) {
    throw new TradeProblemError(
      "ST-4002",
      422,
      "VALIDATION_FAILED",
      "Size, color (min 2 chars), and warehouse bin (min 3 chars) are required.",
    );
  }

  const msrp = assertPositiveDecimalString(payload.msrpExVatEur, "msrpExVatEur");
  const landed = payload.unitLandedCostEur
    ? assertPositiveDecimalString(payload.unitLandedCostEur, "unitLandedCostEur")
    : undefined;

  const existing = findVariantCaseInsensitive(s.variants, sku, size, color);
  const ts = nowUtc();

  if (mode === "create") {
    if (existing) {
      throw new TradeProblemError(
        "ST-4008",
        409,
        "DUPLICATE_VARIANT",
        `Variant ${existing.sku} (${existing.size} / ${existing.color}) already exists. Use Edit to adjust stock.`,
      );
    }
    if (title.length < 2) {
      throw new TradeProblemError(
        "ST-4002",
        422,
        "VALIDATION_FAILED",
        "Product title must be at least 2 characters.",
      );
    }
    const initialQty = assertPositiveIntQuantity(payload.onHand, "onHand", 50000);
    const newVar: VariantKeyMeta = {
      sku,
      title,
      category: payload.category.trim() || "Footwear",
      hsCode: payload.hsCode?.trim() || "6404.11.00",
      size,
      color,
      warehouseBin,
      abcZone: payload.abcZone,
      unitLandedCostEur: landed ?? "45.00",
      msrpExVatEur: msrp,
    };
    s.variants.push(newVar);
    appendLedgerEvent(s.variants, s.ledgerEvents, {
      idempotencyKey: `create-${sku}-${size}-${color}-${Date.now()}`,
      eventType: "CONTAINER_RECEIVED",
      sku,
      size,
      color,
      warehouseBin: newVar.warehouseBin,
      quantityDelta: initialQty,
      reservedDelta: 0,
      allocatedDelta: 0,
      referenceId: "CRUD-CREATE",
      actorRole: (actorRole === "buyer" || actorRole === "retailer" || actorRole === "warehouse" ? actorRole : "admin"),
      occurredAtUtc: ts,
    });
    appendAuditEntry(s.auditChain, actorRole, "VARIANT_CREATED", `${sku}-${size}`, { color, initialQty }, ts);
    return;
  }

  if (!existing) {
    throw new TradeProblemError(
      "ST-4004",
      404,
      "VARIANT_NOT_FOUND",
      `Variant ${sku} (${size} / ${color}) was not found.`,
    );
  }

  existing.title = title || existing.title;
  existing.category = payload.category.trim() || existing.category;
  existing.warehouseBin = warehouseBin || existing.warehouseBin;
  existing.abcZone = payload.abcZone;
  existing.msrpExVatEur = msrp;
  if (landed) existing.unitLandedCostEur = landed;

  if (payload.onHandDelta !== undefined && payload.onHandDelta !== 0) {
    const delta = assertNonZeroIntDelta(payload.onHandDelta, "onHandDelta");
    appendLedgerEvent(s.variants, s.ledgerEvents, {
      idempotencyKey: `cycle-${existing.sku}-${existing.size}-${existing.color}-${Date.now()}`,
      eventType: "CYCLE_COUNT_ADJUSTED",
      sku: existing.sku,
      size: existing.size,
      color: existing.color,
      warehouseBin: existing.warehouseBin,
      quantityDelta: delta,
      reservedDelta: 0,
      allocatedDelta: 0,
      referenceId: "CRUD-EDIT",
      actorRole: (actorRole === "buyer" || actorRole === "retailer" || actorRole === "warehouse" ? actorRole : "admin"),
      occurredAtUtc: ts,
    });
  }
  appendAuditEntry(s.auditChain, actorRole, "VARIANT_UPDATED", `${existing.sku}-${existing.size}`, { color: existing.color, bin: existing.warehouseBin, delta: payload.onHandDelta ?? 0 }, ts);
}

export function deleteInventoryVariant(
  actorRole: string,
  key: { sku: string; size: string; color: string },
) {
  const s = getTradeState();
  s.variants = s.variants.filter((v) => !(v.sku === key.sku && v.size === key.size && v.color === key.color));
  s.ledgerEvents = s.ledgerEvents.filter((e) => !(e.sku === key.sku && e.size === key.size && e.color === key.color));
  appendAuditEntry(s.auditChain, actorRole, "VARIANT_ARCHIVED", `${key.sku}-${key.size}`, { color: key.color }, nowUtc());
}

export function upsertContainer(
  actorRole: string,
  payload: {
    containerNo: string;
    vessel: string;
    originPort: string;
    routeFlag?: ContainerShipment["routeFlag"];
    etaUtc?: string;
    dwellHours?: number;
    verifyAllDocs?: boolean;
  },
) {
  const s = getTradeState();
  const containerNo = payload.containerNo.trim();
  const existing = s.containers.find((c) => c.containerNo === containerNo);
  const ts = nowUtc();

  if (existing) {
    existing.vessel = payload.vessel.trim() || existing.vessel;
    existing.originPort = payload.originPort.trim() || existing.originPort;
    if (payload.routeFlag) existing.routeFlag = payload.routeFlag;
    if (payload.etaUtc) existing.etaUtc = payload.etaUtc;
    if (typeof payload.dwellHours === "number") existing.dwellHours = payload.dwellHours;
    if (payload.verifyAllDocs) {
      existing.documents = existing.documents.map((d) => ({ ...d, verified: true, reference: d.reference === "PENDING" || d.reference === "DRAFT" ? `VER-${d.code}` : d.reference }));
      existing.customsCleared = true;
    }
    appendAuditEntry(s.auditChain, actorRole, "CONTAINER_SAVED", containerNo, { vessel: existing.vessel, cleared: existing.customsCleared }, ts);
  } else {
    s.containers.unshift({
      containerNo,
      vessel: payload.vessel.trim() || "Med Feeder Atlas",
      originPort: payload.originPort.trim() || "PTLEI (Leixoes)",
      destinationPort: "MTMAR",
      routeFlag: payload.routeFlag ?? "MED_FEEDER_DIRECT",
      etaUtc: payload.etaUtc ?? "2027-01-12T10:00:00.000Z",
      dwellHours: typeof payload.dwellHours === "number" ? payload.dwellHours : 16,
      weatherStrikeAlert: false,
      openB2BReservationsImpacted: 0,
      customsCleared: Boolean(payload.verifyAllDocs),
      documents: [
        { code: "CI", label: "Commercial Invoice", required: true, verified: true, reference: "CI-NEW-101" },
        { code: "PL", label: "Packing List", required: true, verified: true, reference: "PL-NEW-101" },
        { code: "BL", label: "Bill of Lading", required: true, verified: Boolean(payload.verifyAllDocs), reference: payload.verifyAllDocs ? "BL-VERIFIED" : "PENDING" },
        { code: "TARIC", label: "HS TARIC Classification", required: true, verified: true, reference: "6404.11.00" },
        { code: "EUR1", label: "Certificate of Origin / EUR.1", required: true, verified: Boolean(payload.verifyAllDocs), reference: payload.verifyAllDocs ? "EUR1-VERIFIED" : "PENDING" },
        { code: "SAD", label: "Malta SAD Import Entry", required: true, verified: Boolean(payload.verifyAllDocs), reference: payload.verifyAllDocs ? "SAD-VERIFIED" : "DRAFT" },
      ],
    });
    appendAuditEntry(s.auditChain, actorRole, "CONTAINER_SAVED", containerNo, { vessel: payload.vessel, created: true }, ts);
  }
}

export function deleteContainer(actorRole: string, containerNo: string) {
  const s = getTradeState();
  s.containers = s.containers.filter((c) => c.containerNo !== containerNo);
  appendAuditEntry(s.auditChain, actorRole, "CONTAINER_REMOVED", containerNo, {}, nowUtc());
}

export function updateQuote(
  actorRole: string,
  payload: {
    id: string;
    quantity?: number;
    pocketPriceEur?: string;
    pocketMarginPct?: number;
    status?: B2BQuoteRecord["status"];
  },
) {
  const s = getTradeState();
  const q = s.quotes.find((item) => item.id === payload.id);
  if (!q) return;
  if (typeof payload.quantity === "number" && payload.quantity > 0) q.quantity = payload.quantity;
  if (payload.pocketPriceEur) q.pocketPriceEur = payload.pocketPriceEur;
  if (typeof payload.pocketMarginPct === "number") q.pocketMarginPct = payload.pocketMarginPct;
  if (payload.status) q.status = payload.status;
  appendAuditEntry(s.auditChain, actorRole, "B2B_QUOTE_UPDATED", q.id, { qty: q.quantity, status: q.status }, nowUtc());
}

export function deleteQuote(actorRole: string, id: string) {
  const s = getTradeState();
  s.quotes = s.quotes.filter((item) => item.id !== id);
  appendAuditEntry(s.auditChain, actorRole, "B2B_QUOTE_CANCELLED", id, {}, nowUtc());
}

export function upsertPickTask(actorRole: string, payload: PickTask) {
  const s = getTradeState();
  const idx = s.pickTasks.findIndex((p) => p.orderId === payload.orderId && p.sku === payload.sku);
  if (idx >= 0) {
    s.pickTasks[idx] = { ...s.pickTasks[idx], ...payload };
  } else {
    s.pickTasks.push(payload);
  }
  appendAuditEntry(s.auditChain, actorRole, "PICK_LINE_SAVED", `${payload.orderId}-${payload.sku}`, { bin: payload.warehouseBin, qty: payload.qty }, nowUtc());
}

export function deletePickTask(actorRole: string, orderId: string, sku: string) {
  const s = getTradeState();
  pushUndoCheckpoint(`Delete pick ${orderId}`);
  s.pickTasks = s.pickTasks.filter((p) => !(p.orderId === orderId && p.sku === sku));
  appendAuditEntry(s.auditChain, actorRole, "PICK_LINE_REMOVED", `${orderId}-${sku}`, {}, nowUtc());
}

export function upsertShop(
  actorRole: string,
  payload: {
    slug: string;
    name: string;
    channel: ShopChannelType;
    discountPct: number;
    vatRatePct: number;
    active?: boolean;
    accentHex?: string;
    tagline?: string;
  },
) {
  const s = getTradeState();
  const cleanSlug = payload.slug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-|-$/g, "");
  pushUndoCheckpoint(`Save shop ${cleanSlug}`);
  const existing = s.shops.find((sh) => sh.slug === cleanSlug);
  if (existing) {
    existing.name = payload.name.trim() || existing.name;
    existing.channel = payload.channel;
    existing.discountPct = Math.max(0, Math.min(60, Number(payload.discountPct)));
    existing.vatRatePct = Math.max(0, Math.min(27, Number(payload.vatRatePct)));
    if (typeof payload.active === "boolean") existing.active = payload.active;
    if (payload.accentHex) existing.accentHex = payload.accentHex;
    if (payload.tagline) existing.tagline = payload.tagline;
    appendAuditEntry(s.auditChain, actorRole, "SHOP_UPDATED", cleanSlug, { name: existing.name, channel: existing.channel }, nowUtc());
    return existing;
  }
  const created: ShopChannel = {
    slug: cleanSlug || `shop-${Date.now().toString().slice(-4)}`,
    name: payload.name.trim() || "New Club Shop",
    channel: payload.channel,
    discountPct: Math.max(0, Math.min(60, Number(payload.discountPct))),
    vatRatePct: Math.max(0, Math.min(27, Number(payload.vatRatePct))),
    active: payload.active ?? true,
    outletRefurbUnits: 0,
    grossRevenueEur: 0,
    realizedMarginEur: 0,
    ordersCount: 0,
    accentHex: payload.accentHex || "#0f766e",
    tagline: payload.tagline || "Custom storefront launched from SportsTrade OS.",
  };
  s.shops.unshift(created);
  appendAuditEntry(s.auditChain, actorRole, "SHOP_CREATED", created.slug, { name: created.name, channel: created.channel }, nowUtc());
  return created;
}

export function cloneShop(actorRole: string, sourceSlug: string): ShopChannel | null {
  const s = getTradeState();
  const src = s.shops.find((sh) => sh.slug === sourceSlug);
  if (!src) return null;
  pushUndoCheckpoint(`Clone shop ${sourceSlug}`);
  const copy: ShopChannel = {
    ...src,
    slug: `${src.slug}-copy-${Date.now().toString().slice(-3)}`,
    name: `${src.name} Copy`,
    grossRevenueEur: 0,
    realizedMarginEur: 0,
    ordersCount: 0,
  };
  s.shops.unshift(copy);
  appendAuditEntry(s.auditChain, actorRole, "SHOP_CLONED", copy.slug, { sourceSlug }, nowUtc());
  return copy;
}

export function deleteShop(actorRole: string, slug: string) {
  const s = getTradeState();
  pushUndoCheckpoint(`Delete shop ${slug}`);
  s.shops = s.shops.filter((sh) => sh.slug !== slug);
  appendAuditEntry(s.auditChain, actorRole, "SHOP_DELETED", slug, {}, nowUtc());
}

export async function checkoutShopOrder(
  actorRole: string,
  input: {
    shopSlug: string;
    customerName: string;
    riskSignal: "standard" | "bot" | "overdue_b2b";
    lines: Array<{ sku: string; size: string; color: string; quantity: number }>;
  },
) {
  const s = getTradeState();
  const shop = s.shops.find((sh) => sh.slug === input.shopSlug);
  if (!shop) {
    return { ok: false as const, code: "ST-4004", detail: "Shop not found." };
  }
  if (!shop.active) {
    return {
      ok: false as const,
      code: "ST-4009",
      detail: `Shop "${shop.name}" is currently paused and not accepting new orders.`,
    };
  }
  const activeLines = input.lines.filter((l) => l.quantity !== 0);
  if (activeLines.length === 0) {
    return { ok: false as const, code: "ST-4002", detail: "Select at least one size quantity." };
  }

  // Strict server-side validation: block negative, fractional, NaN, and overstock (e.g. 9999)
  const projections = projectInventory(s.variants, s.ledgerEvents);
  for (const l of activeLines) {
    try {
      const proj = projections.find(
        (p) => p.sku === l.sku && p.size === l.size && p.color === l.color,
      );
      assertPositiveIntQuantity(l.quantity, `${l.sku} (${l.size})`, proj?.available);
    } catch (err) {
      return {
        ok: false as const,
        code: err instanceof Error && err.message.includes("ST-1002") ? "ST-1002" : "ST-1001",
        detail: err instanceof Error ? err.message : "Invalid quantity.",
      };
    }
  }

  pushUndoCheckpoint(`Checkout ${shop.slug}`);
  const distinctSizes = new Set(activeLines.map((l) => l.size)).size;
  const totalQty = activeLines.reduce((acc, l) => acc + l.quantity, 0);
  const firstVar = s.variants.find((v) => v.sku === activeLines[0].sku) ?? s.variants[0];

  const policy = await evaluateShopOrderPolicy({
    channel: shop.channel,
    unitMsrpEur: firstVar?.msrpExVatEur ?? "149.00",
    wholesaleListEur: firstVar?.wholesaleListEur,
    unitLandedCostEur: firstVar?.unitLandedCostEur ?? "58.40",
    quantity: totalQty,
    shopDiscountPct: shop.discountPct,
    vatRatePct: shop.vatRatePct,
    distinctSizes,
    riskSignal: input.riskSignal,
    overdue60dPlusEur: input.riskSignal === "overdue_b2b" ? 4200 : 0,
    guardrailsEnabled: true,
    lines: activeLines.map((l) => {
      const v = s.variants.find((x) => x.sku === l.sku && x.size === l.size) ?? firstVar;
      return {
        sku: l.sku,
        unitMsrpEur: v?.msrpExVatEur ?? "149.00",
        wholesaleListEur: v?.wholesaleListEur,
        unitLandedCostEur: v?.unitLandedCostEur ?? "58.40",
        quantity: l.quantity,
      };
    }),
  });

  if (policy.decision === "REJECT") {
    appendAuditEntry(s.auditChain, actorRole, "ORDER_REJECTED_MARGIN", shop.slug, { firedRules: policy.firedRules }, nowUtc());
    return { ok: false as const, code: "ST-2003", detail: "Order blocked: margin below 18% safety floor.", firedRules: policy.firedRules };
  }

  const orderId = `OMN-2026-${Math.floor(500 + Math.random() * 499)}`;
  const status: OrderLifecycleState = policy.decision === "HOLD_REVIEW" ? "HOLD_REVIEW" : "CONFIRMED";
  const ts = nowUtc();

  const orderLines: OmnichannelOrderLine[] = activeLines.map((l) => {
    const v = s.variants.find((x) => x.sku === l.sku && x.size === l.size) ?? firstVar;
    return {
      sku: l.sku,
      size: l.size,
      color: l.color,
      quantity: l.quantity,
      unitPriceEur: policy.unitPriceExVatEur,
      unitCostEur: v?.unitLandedCostEur ?? "58.40",
    };
  });

  const order: OmnichannelOrder = {
    id: orderId,
    shopSlug: shop.slug,
    shopName: shop.name,
    channel: shop.channel,
    customerName: input.customerName.trim() || "Walk-In Customer",
    customerCode: shop.channel === "B2B_PORTAL" ? "RET-MT-01" : "B2C-MT-06",
    taxCode: shop.vatRatePct === 0 ? "EU_REVERSE_0" : "MT_VAT_18",
    shippingAddress: "Hal Far / Malta Direct Dispatch",
    paymentStatus: "UNPAID",
    pickedLineKeys: [],
    status,
    lines: orderLines,
    totalUnits: totalQty,
    subtotalExVatEur: policy.subtotalExVatEur,
    vatEur: policy.vatEur,
    totalIncVatEur: policy.totalIncVatEur,
    realizedMarginEur: policy.realizedMarginEur,
    pocketMarginPct: policy.pocketMarginPct,
    firedRules: policy.firedRules,
    invoiceNo: null,
    createdAtUtc: ts,
  };

  s.orders.unshift(order);
  shop.ordersCount += 1;

  if (status === "CONFIRMED") {
    shop.grossRevenueEur = Math.round((shop.grossRevenueEur + Number(policy.subtotalExVatEur)) * 100) / 100;
    shop.realizedMarginEur = Math.round((shop.realizedMarginEur + Number(policy.realizedMarginEur)) * 100) / 100;
    for (const l of orderLines) {
      const v = s.variants.find((x) => x.sku === l.sku && x.size === l.size && x.color === l.color);
      if (v) {
        appendLedgerEvent(s.variants, s.ledgerEvents, {
          idempotencyKey: `ord-res-${orderId}-${l.sku}-${l.size}`,
          eventType: "STOCK_RESERVED",
          sku: l.sku,
          size: l.size,
          color: l.color,
          warehouseBin: v.warehouseBin,
          quantityDelta: 0,
          reservedDelta: l.quantity,
          allocatedDelta: 0,
          referenceId: orderId,
          actorRole: (actorRole === "buyer" || actorRole === "retailer" || actorRole === "warehouse" ? actorRole : "admin"),
          occurredAtUtc: ts,
        });
        s.pickTasks.push({
          orderId,
          sku: l.sku,
          size: l.size,
          color: l.color,
          qty: l.quantity,
          warehouseBin: v.warehouseBin,
          zone: v.abcZone,
          aisle: 1,
          bay: 2,
        });
      }
    }
  } else {
    s.metrics.fraudBlocks += 1;
  }

  appendAuditEntry(s.auditChain, actorRole, status === "HOLD_REVIEW" ? "ORDER_HELD_GUARDRAIL" : "ORDER_CONFIRMED", orderId, { shop: shop.slug, status, firedRules: policy.firedRules }, ts);
  return { ok: true as const, order, policy };
}

export function transitionOmnichannelOrder(
  actorRole: string,
  orderId: string,
  event: OrderLifecycleEvent,
  meta?: {
    boxCount?: number;
    weightKg?: number;
    carrier?: string;
    trackingNo?: string;
    serialNumbers?: string[];
    customizationSpec?: string;
    customizationQcPassed?: boolean;
    channel?: "B2B" | "B2C";
  },
) {
  const s = getTradeState();
  const order = s.orders.find((o) => o.id === orderId);
  if (!order) {
    return { ok: false as const, code: "ST-4004", detail: "Order not found." };
  }
  const result = transitionOrderState(order.status, event);
  if (!result.valid) {
    return { ok: false as const, code: "ST-4009", detail: result.reason ?? "Invalid transition." };
  }

  // Per-article workflow gates enforced BEFORE mutating order.status.
  const orderProfiles = order.lines.map((l) => {
    const v = findVariantCaseInsensitive(s.variants, l.sku, l.size, l.color);
    return {
      line: l,
      variant: v,
      profile: resolveArticleWorkflowProfile({ sku: l.sku, category: v?.category, hsCode: v?.hsCode, workflowType: v?.workflowType }),
    };
  });

  if (result.nextState === "PICKING") {
    const effChannel: "B2B" | "B2C" = meta?.channel ?? (order.channel === "B2B_PORTAL" ? "B2B" : "B2C");
    const pendingAlloc: Array<{ lotNo: string; quantity: number; expiryUtc: string }> = [];
    for (const item of orderProfiles) {
      if (item.profile.requiresFefoLotExpiry && (!order.allocatedLots || order.allocatedLots.length === 0)) {
        try {
          const lots = allocateFefoLot(s.lotBatches, item.line.sku, item.line.quantity, effChannel, "2026-12-26T00:00:00.000Z");
          pendingAlloc.push(...lots);
        } catch (err) {
          if (err instanceof TradeProblemError) {
            return { ok: false as const, code: err.code, detail: err.detail };
          }
          throw err;
        }
      }
    }
    if (pendingAlloc.length > 0) {
      order.allocatedLots = pendingAlloc;
    }
  }

  if (result.nextState === "PACKED") {
    for (const item of orderProfiles) {
      try {
        assertCustomizationPackGate(
          item.profile,
          meta?.customizationSpec ?? order.customizationSpec,
          meta?.customizationQcPassed ?? order.customizationQcPassed,
        );
        if (item.profile.requiresSerialTracking && meta?.serialNumbers !== undefined) {
          order.serialNumbers = verifyAndConsumeSerialsForPack(
            s.serialUnits,
            item.line.sku,
            item.line.quantity,
            meta.serialNumbers,
            order.id,
          );
        }
        if (item.profile.hazmatUnCode) {
          assertHazmatCarrierAndBin(item.profile, meta?.carrier ?? null, item.variant?.warehouseBin ?? null);
          order.hazmatUnCode = item.profile.hazmatUnCode;
        }
      } catch (err) {
        if (err instanceof TradeProblemError) {
          return { ok: false as const, code: err.code, detail: err.detail };
        }
        throw err;
      }
    }
  }

  // Validate ST-3004 carrier label gate & ST-3008 hazmat carrier BEFORE mutating order.status.
  if (result.nextState === "SHIPPED") {
    const resolvedTracking = meta?.trackingNo?.trim() || order.trackingNo;
    if (!order.sscc18 || !resolvedTracking) {
      return {
        ok: false as const,
        code: "ST-3004",
        detail: "Carrier label and SSCC-18 are required before marking an order SHIPPED.",
      };
    }
    for (const item of orderProfiles) {
      try {
        assertHazmatCarrierAndBin(item.profile, meta?.carrier ?? order.carrier ?? null, null);
      } catch (err) {
        if (err instanceof TradeProblemError) {
          return { ok: false as const, code: err.code, detail: err.detail };
        }
        throw err;
      }
    }
  }

  pushUndoCheckpoint(`Transition ${orderId} to ${result.nextState}`);
  order.status = result.nextState;
  const ts = nowUtc();
  const safeActor: "admin" | "buyer" | "retailer" | "warehouse" =
    actorRole === "buyer" || actorRole === "retailer" || actorRole === "warehouse" ? actorRole : "admin";

  if (result.nextState === "PICKING") {
    for (const l of order.lines) {
      const v = findVariantCaseInsensitive(s.variants, l.sku, l.size, l.color);
      if (v) {
        try {
          appendLedgerEvent(s.variants, s.ledgerEvents, {
            idempotencyKey: `ord-alloc-${orderId}-${l.sku}-${l.size}`,
            eventType: "RESERVATION_ALLOCATED",
            sku: v.sku,
            size: v.size,
            color: v.color,
            warehouseBin: v.warehouseBin,
            quantityDelta: 0,
            reservedDelta: -l.quantity,
            allocatedDelta: l.quantity,
            referenceId: orderId,
            actorRole: safeActor,
            occurredAtUtc: ts,
          });
        } catch {
          // If already allocated or insufficient reserved bucket, preserve non-negative invariant
        }
      }
    }
  }

  if (result.nextState === "PACKED") {
    order.packedAtUtc = ts;
    order.packedBoxCount = Math.max(1, Math.floor(Number(meta?.boxCount ?? 1)));
    order.packedWeightKg = Math.max(0.1, Math.round(Number(meta?.weightKg ?? 1.5) * 10) / 10);
    const hasHazmat = orderProfiles.some((item) => Boolean(item.profile.hazmatUnCode));
    const defaultCarrierCode = hasHazmat ? "EU_ROAD_FREIGHT" : "DHL_EXPRESS_MT";
    const label = buildSandboxLabel({
      orderId: order.id,
      destinationCountryIso: "MT",
      weightKg: order.packedWeightKg,
      carrierCode: defaultCarrierCode,
    });
    order.sscc18 = label.sscc18;
    order.carrier = meta?.carrier?.trim() || order.carrier || label.carrierCode;
    order.trackingNo = meta?.trackingNo?.trim() || order.trackingNo || label.trackingNumber;
    order.pickedLineKeys = order.lines.map((l) => `${l.sku}|${l.size}|${l.color}`);
    if (meta?.customizationSpec) order.customizationSpec = meta.customizationSpec;
    if (meta?.customizationQcPassed !== undefined) order.customizationQcPassed = meta.customizationQcPassed;
  }

  if (result.nextState === "INVOICED" && !order.invoiceNo) {
    order.invoiceNo = `INV-MT-2026-${Math.floor(1002 + Math.random() * 899)}`;
  }

  if (result.nextState === "PAID") {
    order.paymentStatus = "PAID";
    order.paidAtUtc = ts;
  }

  if (result.nextState === "SHIPPED") {
    const resolvedTracking = meta?.trackingNo?.trim() || order.trackingNo || "";
    order.carrier = meta?.carrier?.trim() || order.carrier || "DHL_EXPRESS_MT";
    order.trackingNo = resolvedTracking;
    order.shippedAtUtc = ts;
    for (const l of order.lines) {
      const v = findVariantCaseInsensitive(s.variants, l.sku, l.size, l.color);
      if (v) {
        const proj = projectInventory(s.variants, s.ledgerEvents).find(
          (p) => p.sku === v.sku && p.size === v.size && p.color === v.color,
        );
        const useAllocated = (proj?.allocated ?? 0) >= l.quantity;
        appendLedgerEvent(s.variants, s.ledgerEvents, {
          idempotencyKey: `ord-ship-${orderId}-${l.sku}-${l.size}`,
          eventType: "ORDER_SHIPPED",
          sku: v.sku,
          size: v.size,
          color: v.color,
          warehouseBin: v.warehouseBin,
          quantityDelta: -l.quantity,
          reservedDelta: useAllocated ? 0 : -Math.min(proj?.reserved ?? 0, l.quantity),
          allocatedDelta: useAllocated ? -l.quantity : 0,
          referenceId: orderId,
          actorRole: safeActor,
          occurredAtUtc: ts,
        });
      }
    }
  }

  appendAuditEntry(s.auditChain, actorRole, `ORDER_${result.nextState}`, orderId, { event: event.type, invoiceNo: order.invoiceNo, trackingNo: order.trackingNo }, ts);
  return { ok: true as const, order };
}

export function createOrderRma(
  actorRole: string,
  input: {
    orderId: string;
    sku: string;
    size: string;
    color: string;
    quantity: number;
    reason: string;
    serialNumber?: string;
  },
): RmaRecord {
  const s = getTradeState();
  const order = s.orders.find((o) => o.id === input.orderId);
  if (!order) {
    throw new TradeProblemError("ST-4004", 404, "ORDER_NOT_FOUND", `Order "${input.orderId}" not found.`);
  }
  if (!["SHIPPED", "INVOICED", "PAID", "RMA_RETURNED"].includes(order.status)) {
    throw new TradeProblemError(
      "ST-4002",
      422,
      "ORDER_NOT_SHIPPED",
      `Cannot open RMA for order ${order.id} while status is "${order.status}". Ship the order first.`,
    );
  }
  const line = order.lines.find(
    (l) =>
      l.sku.toUpperCase() === input.sku.trim().toUpperCase() &&
      l.size.toUpperCase() === input.size.trim().toUpperCase() &&
      l.color.toLowerCase() === input.color.trim().toLowerCase(),
  );
  if (!line) {
    throw new TradeProblemError(
      "ST-4002",
      422,
      "LINE_NOT_IN_ORDER",
      `SKU ${input.sku} (${input.size} / ${input.color}) is not on order ${order.id}.`,
    );
  }
  const existingReturned = s.rmas
    .filter((r) => r.orderId === order.id && r.sku === line.sku && r.size === line.size && r.color === line.color)
    .reduce((sum, r) => sum + r.quantity, 0);
  const remainingReturnable = line.quantity - existingReturned;
  const qty = assertPositiveIntQuantity(input.quantity, "quantity", remainingReturnable);
  const reason = input.reason.trim();
  if (reason.length < 4) {
    throw new TradeProblemError("ST-4002", 422, "VALIDATION_FAILED", "Return reason must be at least 4 characters.");
  }

  const variantMeta = findVariantCaseInsensitive(s.variants, line.sku, line.size, line.color);
  const profile = resolveArticleWorkflowProfile({
    sku: line.sku,
    category: variantMeta?.category,
    hsCode: variantMeta?.hsCode,
    workflowType: variantMeta?.workflowType,
  });
  assertArticleRmaRequestAllowed(profile, reason, s.serialUnits, order.id, line.sku, input.serialNumber);

  const rma: RmaRecord = {
    id: `RMA-2026-${Math.floor(810 + s.rmas.length + Math.random() * 90)}`,
    orderId: order.id,
    sku: line.sku,
    size: line.size,
    color: line.color,
    quantity: qty,
    reason,
    status: "RECEIVED",
    createdAtUtc: nowUtc(),
  };
  s.rmas.unshift(rma);
  appendAuditEntry(s.auditChain, actorRole, "RMA_REQUESTED", rma.id, { orderId: order.id, sku: line.sku, qty });
  return rma;
}

export function creditOutletRefurbPool(qty: number) {
  const s = getTradeState();
  const outlet = s.shops.find((sh) => sh.slug === "hal-far-outlet");
  if (outlet) {
    outlet.outletRefurbUnits += Math.max(0, qty);
  }
}
