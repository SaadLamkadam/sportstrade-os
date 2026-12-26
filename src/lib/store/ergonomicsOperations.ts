import { appendAuditEntry } from "@/lib/domain/auditObservabilityFlags";
import { evaluateCreditExposure } from "@/lib/domain/b2bCreditPricing";
import {
  assertPositiveDecimalString,
  assertPositiveIntQuantity,
  nowUtc,
  TradeProblemError,
} from "@/lib/domain/errors";
import {
  appendLedgerEvent,
  projectInventory,
  type TradeRole,
  type WarehouseLocationId,
} from "@/lib/domain/inventoryLedger";
import { calculateLandedCost, type FxScenario } from "@/lib/domain/landedCost";
import { Money } from "@/lib/domain/money";
import { getTradeState } from "./tradeStore";

export interface StockTransferOrder {
  id: string;
  fromLocation: WarehouseLocationId;
  toLocation: WarehouseLocationId;
  sku: string;
  size: string;
  color: string;
  quantity: number;
  status: "IN_TRANSIT" | "RECEIVED";
  createdAtUtc: string;
  receivedAtUtc?: string | null;
}

export interface BlindGrnLineResult {
  sku: string;
  size: string;
  color: string;
  expectedQty: number;
  countedGoodQty: number;
  damagedQty: number;
  shortageQty: number;
  unitLandedCostEur: string;
}

export interface BlindGrnReceipt {
  id: string;
  poId: string;
  containerNo: string;
  expectedTotal: number;
  goodTotal: number;
  damagedTotal: number;
  shortageTotal: number;
  variancePct: number;
  lines: BlindGrnLineResult[];
  receivedAtUtc: string;
}

export interface ArPaymentRecord {
  id: string;
  accountCode: string;
  sepaReference: string;
  amountEur: string;
  previousOverdue60dEur: string;
  newOverdue60dEur: string;
  liftedHold: boolean;
  recordedAtUtc: string;
}

export interface ErgonomicsExtensions {
  stateVersion: number;
  transferOrders: StockTransferOrder[];
  grnReceipts: BlindGrnReceipt[];
  arPayments: ArPaymentRecord[];
}

const globalForExt = globalThis as unknown as {
  __sportstradeExt?: ErgonomicsExtensions;
};

export function getErgonomicsExtensions(): ErgonomicsExtensions {
  if (!globalForExt.__sportstradeExt) {
    globalForExt.__sportstradeExt = {
      stateVersion: 1,
      transferOrders: [
        {
          id: "TRF-2026-101",
          fromLocation: "LOC-HAL-FAR",
          toLocation: "LOC-SLIEMA-RET",
          sku: "RUN-CARB-01",
          size: "EU 42",
          color: "Harbor Teal",
          quantity: 10,
          status: "IN_TRANSIT",
          createdAtUtc: "2026-12-23T09:00:00.000Z",
          receivedAtUtc: null,
        },
      ],
      grnReceipts: [],
      arPayments: [],
    };
  }
  return globalForExt.__sportstradeExt;
}

export function resetErgonomicsExtensions() {
  globalForExt.__sportstradeExt = {
    stateVersion: 1,
    transferOrders: [],
    grnReceipts: [],
    arPayments: [],
  };
}

export function assertOptimisticVersion(expectedVersion?: number): void {
  if (expectedVersion === undefined) return;
  const ext = getErgonomicsExtensions();
  if (expectedVersion !== ext.stateVersion) {
    throw new TradeProblemError(
      "ST-4012",
      409,
      "OPTIMISTIC_LOCK_CONFLICT",
      `Workspace was updated by another request (expected version ${expectedVersion}, current ${ext.stateVersion}). Refresh and retry.`,
    );
  }
}

export function bumpStateVersion(): number {
  const ext = getErgonomicsExtensions();
  ext.stateVersion += 1;
  return ext.stateVersion;
}

export function upsertSizeMatrixBatch(
  actorRole: TradeRole,
  input: {
    sku: string;
    title: string;
    category: string;
    color: string;
    warehouseBinPrefix: string;
    abcZone: "A" | "B" | "C";
    msrpExVatEur: string;
    unitLandedCostEur?: string;
    locationId?: WarehouseLocationId;
    sizeQuantities: Array<{ size: string; quantity: number }>;
    expectedVersion?: number;
  },
): { createdCount: number; updatedCount: number; totalUnitsAdded: number; stateVersion: number } {
  assertOptimisticVersion(input.expectedVersion);
  const s = getTradeState();
  const sku = input.sku.trim().toUpperCase();
  const title = input.title.trim();
  const color = input.color.trim();
  const msrp = assertPositiveDecimalString(input.msrpExVatEur, "msrpExVatEur");
  const landed = input.unitLandedCostEur
    ? assertPositiveDecimalString(input.unitLandedCostEur, "unitLandedCostEur")
    : "52.00";

  if (sku.length < 3 || !/^[A-Z0-9-]+$/.test(sku)) {
    throw new TradeProblemError("ST-4002", 422, "VALIDATION_FAILED", "SKU must be >= 3 chars (A-Z, 0-9, hyphen).");
  }
  if (title.length < 2 || color.length < 2) {
    throw new TradeProblemError("ST-4002", 422, "VALIDATION_FAILED", "Product title and color are required.");
  }

  const activeRows = input.sizeQuantities.filter((r) => r.quantity !== 0);
  if (activeRows.length === 0) {
    throw new TradeProblemError("ST-4002", 422, "VALIDATION_FAILED", "Enter at least one size quantity greater than zero.");
  }

  // Validate all quantities before mutating anything (atomic batch)
  for (const row of activeRows) {
    assertPositiveIntQuantity(row.quantity, `${sku} ${row.size}`, 50000);
  }

  let createdCount = 0;
  let updatedCount = 0;
  let totalUnitsAdded = 0;
  const ts = nowUtc();

  for (let i = 0; i < activeRows.length; i++) {
    const row = activeRows[i];
    const size = row.size.trim();
    const existing = s.variants.find(
      (v) =>
        v.sku.toUpperCase() === sku &&
        v.size.toUpperCase() === size.toUpperCase() &&
        v.color.toLowerCase() === color.toLowerCase(),
    );
    const bin = existing?.warehouseBin ?? `${input.warehouseBinPrefix.trim() || "HF-A01"}-${String(i + 1).padStart(2, "0")}`;

    if (!existing) {
      s.variants.push({
        sku,
        title,
        category: input.category || "Footwear",
        hsCode: "6404.11.00",
        size,
        color,
        warehouseBin: bin,
        abcZone: input.abcZone,
        unitLandedCostEur: landed,
        msrpExVatEur: msrp,
        locationId: input.locationId ?? "LOC-HAL-FAR",
      });
      createdCount += 1;
    } else {
      updatedCount += 1;
    }

    appendLedgerEvent(s.variants, s.ledgerEvents, {
      idempotencyKey: `matrix-${sku}-${size}-${color}-${Date.now()}-${i}`,
      eventType: "CONTAINER_RECEIVED",
      sku: existing?.sku ?? sku,
      size: existing?.size ?? size,
      color: existing?.color ?? color,
      warehouseBin: bin,
      quantityDelta: row.quantity,
      reservedDelta: 0,
      allocatedDelta: 0,
      referenceId: "SIZE-MATRIX-BATCH",
      actorRole,
      occurredAtUtc: ts,
    });
    totalUnitsAdded += row.quantity;
  }

  appendAuditEntry(s.auditChain, actorRole, "SIZE_MATRIX_COMMITTED", sku, {
    color,
    createdCount,
    updatedCount,
    totalUnitsAdded,
  }, ts);

  return {
    createdCount,
    updatedCount,
    totalUnitsAdded,
    stateVersion: bumpStateVersion(),
  };
}

export function receiveBlindContainerGrn(
  actorRole: TradeRole,
  input: {
    poId: string;
    containerNo: string;
    hasFtaCertificate?: boolean;
    fxScenario?: FxScenario;
    countedLines: Array<{ sku: string; size: string; color: string; countedGoodQty: number; damagedQty: number }>;
    expectedVersion?: number;
  },
): BlindGrnReceipt {
  assertOptimisticVersion(input.expectedVersion);
  const s = getTradeState();
  const po = s.purchaseOrders.find((p) => p.id === input.poId);
  if (!po) {
    throw new TradeProblemError("ST-4004", 404, "PO_NOT_FOUND", `Purchase order "${input.poId}" not found.`);
  }

  const landed = calculateLandedCost({
    scenario: input.fxScenario ?? "BASE_EUR_USD_108",
    oceanFreightEur: "3850.00",
    marineInsuranceRate: "0.0065",
    maltaPortThcEur: "640.00",
    localHaulageHalFarEur: "420.00",
    lines: po.lines.map((l) => ({
      sku: l.sku,
      hsCode: l.sku.startsWith("FBL") ? "9506.62.00" : l.sku.startsWith("PAD") ? "9506.51.00" : "6404.11.00",
      quantity: l.quantity,
      unitFobUsd: (Number(l.unitFobEur) * 1.08).toFixed(2),
      cbmPerUnit: 0.011,
      hasFtaCertificate: Boolean(input.hasFtaCertificate),
    })),
  });

  const ts = nowUtc();
  const results: BlindGrnLineResult[] = [];
  let expectedTotal = 0;
  let goodTotal = 0;
  let damagedTotal = 0;
  let shortageTotal = 0;

  for (let i = 0; i < po.lines.length; i++) {
    const poLine = po.lines[i];
    const counted = input.countedLines.find(
      (c) =>
        c.sku.toUpperCase() === poLine.sku.toUpperCase() &&
        c.size.toUpperCase() === poLine.size.toUpperCase(),
    );
    const goodQty = Math.max(0, Math.floor(Number(counted?.countedGoodQty ?? 0)));
    const dmgQty = Math.max(0, Math.floor(Number(counted?.damagedQty ?? 0)));
    const shortage = Math.max(0, poLine.quantity - (goodQty + dmgQty));
    const unitLanded = landed.lines[i]?.unitLandedExVatEur ?? poLine.unitFobEur;

    expectedTotal += poLine.quantity;
    goodTotal += goodQty;
    damagedTotal += dmgQty;
    shortageTotal += shortage;

    if (goodQty > 0) {
      const existing = s.variants.find(
        (v) => v.sku === poLine.sku && v.size === poLine.size && v.color === poLine.color,
      );
      if (existing) {
        existing.unitLandedCostEur = unitLanded;
        appendLedgerEvent(s.variants, s.ledgerEvents, {
          idempotencyKey: `grn-${po.id}-${poLine.sku}-${poLine.size}-${Date.now()}-${i}`,
          eventType: "CONTAINER_RECEIVED",
          sku: existing.sku,
          size: existing.size,
          color: existing.color,
          warehouseBin: existing.warehouseBin,
          quantityDelta: goodQty,
          reservedDelta: 0,
          allocatedDelta: 0,
          referenceId: `GRN-${po.id}`,
          actorRole,
          occurredAtUtc: ts,
        });
      }
    }

    results.push({
      sku: poLine.sku,
      size: poLine.size,
      color: poLine.color,
      expectedQty: poLine.quantity,
      countedGoodQty: goodQty,
      damagedQty: dmgQty,
      shortageQty: shortage,
      unitLandedCostEur: unitLanded,
    });
  }

  po.status = "RECEIVED";
  const variancePct =
    expectedTotal === 0
      ? 0
      : Math.round(((shortageTotal + damagedTotal) / expectedTotal) * 1000) / 10;

  const receipt: BlindGrnReceipt = {
    id: `GRN-2026-${100 + getErgonomicsExtensions().grnReceipts.length + 1}`,
    poId: po.id,
    containerNo: input.containerNo || po.containerNo || "DIRECT-DOCK",
    expectedTotal,
    goodTotal,
    damagedTotal,
    shortageTotal,
    variancePct,
    lines: results,
    receivedAtUtc: ts,
  };
  getErgonomicsExtensions().grnReceipts.unshift(receipt);
  bumpStateVersion();
  appendAuditEntry(s.auditChain, actorRole, "BLIND_GRN_RECEIVED", receipt.id, {
    poId: po.id,
    goodTotal,
    damagedTotal,
    shortageTotal,
    variancePct,
  }, ts);

  return receipt;
}

export function createAndAdvanceTransfer(
  actorRole: TradeRole,
  input:
    | {
        action: "create";
        fromLocation: WarehouseLocationId;
        toLocation: WarehouseLocationId;
        sku: string;
        size: string;
        color: string;
        quantity: number;
      }
    | {
        action: "receive";
        transferId: string;
      },
): StockTransferOrder {
  const s = getTradeState();
  const ext = getErgonomicsExtensions();
  const ts = nowUtc();

  if (input.action === "create") {
    if (input.fromLocation === input.toLocation) {
      throw new TradeProblemError("ST-4002", 422, "VALIDATION_FAILED", "Source and destination locations must differ.");
    }
    const proj = projectInventory(s.variants, s.ledgerEvents).find(
      (p) => p.sku === input.sku && p.size === input.size && p.color === input.color,
    );
    if (!proj) {
      throw new TradeProblemError("ST-4004", 404, "VARIANT_NOT_FOUND", "Variant not found.");
    }
    const qty = assertPositiveIntQuantity(input.quantity, "quantity", proj.available);

    appendLedgerEvent(s.variants, s.ledgerEvents, {
      idempotencyKey: `trf-out-${Date.now()}-${qty}`,
      eventType: "RESERVATION_ALLOCATED",
      sku: proj.sku,
      size: proj.size,
      color: proj.color,
      warehouseBin: proj.warehouseBin,
      quantityDelta: 0,
      reservedDelta: 0,
      allocatedDelta: qty,
      referenceId: `TRF-${input.toLocation}`,
      actorRole,
      occurredAtUtc: ts,
    });

    const trf: StockTransferOrder = {
      id: `TRF-2026-${101 + ext.transferOrders.length + 1}`,
      fromLocation: input.fromLocation,
      toLocation: input.toLocation,
      sku: proj.sku,
      size: proj.size,
      color: proj.color,
      quantity: qty,
      status: "IN_TRANSIT",
      createdAtUtc: ts,
      receivedAtUtc: null,
    };
    ext.transferOrders.unshift(trf);
    bumpStateVersion();
    appendAuditEntry(s.auditChain, actorRole, "STOCK_TRANSFER_CREATED", trf.id, {
      from: trf.fromLocation,
      to: trf.toLocation,
      qty,
    }, ts);
    return trf;
  }

  const found = ext.transferOrders.find((t) => t.id === input.transferId);
  if (!found) {
    throw new TradeProblemError("ST-4004", 404, "TRANSFER_NOT_FOUND", `Transfer "${input.transferId}" not found.`);
  }
  if (found.status === "RECEIVED") {
    throw new TradeProblemError("ST-4009", 409, "ALREADY_RECEIVED", `Transfer "${found.id}" was already received.`);
  }

  const variant = s.variants.find(
    (v) => v.sku === found.sku && v.size === found.size && v.color === found.color,
  );
  if (variant) {
    const proj = projectInventory(s.variants, s.ledgerEvents).find(
      (p) => p.sku === variant.sku && p.size === variant.size && p.color === variant.color,
    );
    const releaseAlloc = Math.min(proj?.allocated ?? 0, found.quantity);
    if (releaseAlloc > 0) {
      appendLedgerEvent(s.variants, s.ledgerEvents, {
        idempotencyKey: `trf-in-${found.id}-${Date.now()}`,
        eventType: "CYCLE_COUNT_ADJUSTED",
        sku: variant.sku,
        size: variant.size,
        color: variant.color,
        warehouseBin: variant.warehouseBin,
        quantityDelta: 0,
        reservedDelta: 0,
        allocatedDelta: -releaseAlloc,
        referenceId: found.id,
        actorRole,
        occurredAtUtc: ts,
      });
    }
    variant.locationId = found.toLocation;
  }

  found.status = "RECEIVED";
  found.receivedAtUtc = ts;
  bumpStateVersion();
  appendAuditEntry(s.auditChain, actorRole, "STOCK_TRANSFER_RECEIVED", found.id, {
    to: found.toLocation,
    qty: found.quantity,
  }, ts);
  return found;
}

export function recordSepaArPayment(
  actorRole: TradeRole,
  input: {
    accountCode: string;
    amountEur: string;
    sepaReference: string;
    expectedVersion?: number;
  },
): ArPaymentRecord {
  assertOptimisticVersion(input.expectedVersion);
  const s = getTradeState();
  const account = s.retailers.find((r) => r.accountCode === input.accountCode);
  if (!account) {
    throw new TradeProblemError("ST-4004", 404, "ACCOUNT_NOT_FOUND", `Account "${input.accountCode}" not found.`);
  }
  const amountStr = assertPositiveDecimalString(input.amountEur, "amountEur");
  const ref = input.sepaReference.trim();
  if (ref.length < 3) {
    throw new TradeProblemError("ST-4002", 422, "VALIDATION_FAILED", "SEPA reference must be at least 3 characters.");
  }

  const prevExposure = evaluateCreditExposure(account);
  let remaining = Money.parse(amountStr, "EUR");

  const bucketKeys = [
    "ar90PlusEur",
    "ar61to90Eur",
    "ar31to60Eur",
    "ar1to30Eur",
    "arCurrentEur",
  ] as const;

  for (const key of bucketKeys) {
    if (remaining.toNumber() <= 0) break;
    const current = Money.parse(account[key], "EUR");
    if (current.toNumber() <= 0) continue;
    const apply = Math.min(current.toNumber(), remaining.toNumber());
    account[key] = Money.parse((current.toNumber() - apply).toFixed(2), "EUR").toFixed2();
    remaining = Money.parse((remaining.toNumber() - apply).toFixed(2), "EUR");
  }

  const nextExposure = evaluateCreditExposure(account);
  const liftedHold = prevExposure.onHold && !nextExposure.onHold;

  const payment: ArPaymentRecord = {
    id: `PAY-SEPA-${100 + getErgonomicsExtensions().arPayments.length + 1}`,
    accountCode: account.accountCode,
    sepaReference: ref,
    amountEur: amountStr,
    previousOverdue60dEur: prevExposure.overdue60dPlusEur,
    newOverdue60dEur: nextExposure.overdue60dPlusEur,
    liftedHold,
    recordedAtUtc: nowUtc(),
  };
  getErgonomicsExtensions().arPayments.unshift(payment);
  bumpStateVersion();
  appendAuditEntry(s.auditChain, actorRole, "SEPA_PAYMENT_ALLOCATED", payment.id, {
    accountCode: account.accountCode,
    amountEur: amountStr,
    sepaReference: ref,
    liftedHold,
  }, payment.recordedAtUtc);

  return payment;
}

export function splitBackorderOrder(
  actorRole: TradeRole,
  input: {
    sku: string;
    size: string;
    color: string;
    requestedQty: number;
    customerName: string;
    inboundContainerNo?: string;
  },
) {
  const s = getTradeState();
  const proj = projectInventory(s.variants, s.ledgerEvents).find(
    (p) => p.sku === input.sku && p.size === input.size && p.color === input.color,
  );
  if (!proj) {
    throw new TradeProblemError("ST-4004", 404, "VARIANT_NOT_FOUND", "Variant not found.");
  }
  const reqQty = assertPositiveIntQuantity(input.requestedQty, "requestedQty", 10000);
  const shipNowQty = Math.min(reqQty, Math.max(0, proj.available));
  const backorderQty = reqQty - shipNowQty;
  const ts = nowUtc();
  const unitPrice = Number(proj.msrpExVatEur);
  const unitCost = Number(proj.unitLandedCostEur);

  let immediateOrderId: string | null = null;
  let backorderId: string | null = null;

  if (shipNowQty > 0) {
    immediateOrderId = `OMN-2026-${Math.floor(700 + Math.random() * 199)}`;
    const sub = unitPrice * shipNowQty;
    const vat = sub * 0.18;
    const margin = (unitPrice - unitCost) * shipNowQty;
    s.orders.unshift({
      id: immediateOrderId,
      shopSlug: "malta-athletics",
      shopName: "Malta Athletics Flagship",
      channel: "B2C_WEB",
      customerName: input.customerName.trim() || "Walk-In Customer",
      customerCode: "B2C-MT-06",
      taxCode: "MT_VAT_18",
      shippingAddress: "Hal Far Direct Dispatch",
      paymentStatus: "UNPAID",
      pickedLineKeys: [],
      status: "CONFIRMED",
      lines: [{ sku: proj.sku, size: proj.size, color: proj.color, quantity: shipNowQty, unitPriceEur: proj.msrpExVatEur, unitCostEur: proj.unitLandedCostEur }],
      totalUnits: shipNowQty,
      subtotalExVatEur: sub.toFixed(2),
      vatEur: vat.toFixed(2),
      totalIncVatEur: (sub + vat).toFixed(2),
      realizedMarginEur: margin.toFixed(2),
      pocketMarginPct: sub > 0 ? Math.round((margin / sub) * 1000) / 10 : 0,
      firedRules: ["split-ship-immediate"],
      invoiceNo: null,
      createdAtUtc: ts,
    });
    appendLedgerEvent(s.variants, s.ledgerEvents, {
      idempotencyKey: `split-res-${immediateOrderId}-${proj.sku}-${proj.size}`,
      eventType: "STOCK_RESERVED",
      sku: proj.sku,
      size: proj.size,
      color: proj.color,
      warehouseBin: proj.warehouseBin,
      quantityDelta: 0,
      reservedDelta: shipNowQty,
      allocatedDelta: 0,
      referenceId: immediateOrderId,
      actorRole,
      occurredAtUtc: ts,
    });
  }

  if (backorderQty > 0) {
    backorderId = `BO-2026-${Math.floor(100 + Math.random() * 899)}`;
    const sub = unitPrice * backorderQty;
    const vat = sub * 0.18;
    const margin = (unitPrice - unitCost) * backorderQty;
    const containerRef = input.inboundContainerNo || "MSCU8492014 [SYNTH]";
    s.orders.unshift({
      id: backorderId,
      shopSlug: "malta-athletics",
      shopName: "Malta Athletics Flagship",
      channel: "B2C_WEB",
      customerName: input.customerName.trim() || "Walk-In Customer",
      customerCode: "B2C-MT-06",
      taxCode: "MT_VAT_18",
      shippingAddress: "Hal Far Direct Dispatch",
      paymentStatus: "UNPAID",
      pickedLineKeys: [],
      status: "QUOTED",
      lines: [{ sku: proj.sku, size: proj.size, color: proj.color, quantity: backorderQty, unitPriceEur: proj.msrpExVatEur, unitCostEur: proj.unitLandedCostEur }],
      totalUnits: backorderQty,
      subtotalExVatEur: sub.toFixed(2),
      vatEur: vat.toFixed(2),
      totalIncVatEur: (sub + vat).toFixed(2),
      realizedMarginEur: margin.toFixed(2),
      pocketMarginPct: sub > 0 ? Math.round((margin / sub) * 1000) / 10 : 0,
      firedRules: [`BACKORDER_LINKED:${containerRef}`],
      invoiceNo: null,
      createdAtUtc: ts,
    });
  }

  bumpStateVersion();
  appendAuditEntry(s.auditChain, actorRole, "ORDER_SPLIT_BACKORDER", immediateOrderId ?? backorderId ?? "SPLIT", {
    requestedQty: reqQty,
    shipNowQty,
    backorderQty,
  }, ts);

  return {
    shipNowQty,
    backorderQty,
    immediateOrderId,
    backorderId,
    stateVersion: getErgonomicsExtensions().stateVersion,
  };
}
