import {
  appendLedgerEvent,
  projectInventory,
  type LedgerEvent,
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
import { nowUtc } from "@/lib/domain/errors";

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
    },
  ];

  const ledgerEvents: LedgerEvent[] = [];
  const initStock: Array<[string, string, string, string, number, number, number]> = [
    ["RUN-CARB-01", "EU 41", "Harbor Teal", "HF-A01-01", 180, 24, 18],
    ["RUN-CARB-01", "EU 42", "Harbor Teal", "HF-A01-02", 240, 40, 32],
    ["RUN-CARB-01", "EU 43", "Solar Clay", "HF-B02-04", 120, 14, 10],
    ["PAD-PRO-09", "OS", "Petrol Slate", "HF-A02-03", 150, 20, 15],
    ["TRI-WET-04", "M", "Deep Sea", "HF-C05-01", 65, 10, 6],
    ["FBL-MTC-05", "Size 5", "White/Amber", "HF-B03-02", 420, 60, 40],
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

const globalForTrade = globalThis as unknown as { __sportstradeState?: TradeState };

export function getTradeState(): TradeState {
  if (!globalForTrade.__sportstradeState) {
    globalForTrade.__sportstradeState = buildSeedState();
  }
  return globalForTrade.__sportstradeState;
}

export function buildPublicSnapshot() {
  const s = getTradeState();
  const projections = projectInventory(s.variants, s.ledgerEvents);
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
    quotes: s.quotes,
    slotting,
    wavePreview,
    flags: s.flags,
    auditRecent: s.auditChain.slice(-8).reverse(),
    traceSpans: s.traceSpans.slice(-10).reverse(),
    metrics: s.metrics,
  };
}
