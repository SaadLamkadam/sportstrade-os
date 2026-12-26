import { createHash } from "node:crypto";
import { assertUtcTimestamp, nowUtc, TradeProblemError } from "./errors";

export type TradeRole = "admin" | "buyer" | "retailer" | "warehouse";

export type LedgerEventType =
  | "CONTAINER_RECEIVED"
  | "STOCK_RESERVED"
  | "RESERVATION_ALLOCATED"
  | "WAVE_PICKED"
  | "ORDER_SHIPPED"
  | "RETURN_GRADED_RESTOCK"
  | "CYCLE_COUNT_ADJUSTED";

export interface LedgerEvent {
  id: string;
  idempotencyKey: string;
  payloadHash: string;
  eventType: LedgerEventType;
  sku: string;
  size: string;
  color: string;
  warehouseBin: string;
  quantityDelta: number;
  reservedDelta: number;
  allocatedDelta: number;
  referenceId: string;
  actorRole: TradeRole;
  occurredAtUtc: string;
}

export type WarehouseLocationId = "LOC-HAL-FAR" | "LOC-SLIEMA-RET" | "LOC-OUTLET-QA";

export interface VariantStockProjection {
  sku: string;
  title: string;
  category: string;
  hsCode: string;
  size: string;
  color: string;
  warehouseBin: string;
  abcZone: "A" | "B" | "C";
  unitLandedCostEur: string;
  msrpExVatEur: string;
  locationId?: WarehouseLocationId;
  ean13?: string;
  wholesaleListEur?: string;
  supplierCode?: string;
  reorderPoint?: number;
  moq?: number;
  workflowType?: string;
  onHand: number;
  reserved: number;
  allocated: number;
  available: number;
}

export interface VariantKeyMeta {
  sku: string;
  title: string;
  category: string;
  hsCode: string;
  size: string;
  color: string;
  warehouseBin: string;
  abcZone: "A" | "B" | "C";
  unitLandedCostEur: string;
  msrpExVatEur: string;
  locationId?: WarehouseLocationId;
  ean13?: string;
  wholesaleListEur?: string;
  supplierCode?: string;
  reorderPoint?: number;
  moq?: number;
  workflowType?: string;
}

export function variantKey(sku: string, size: string, color: string): string {
  return `${sku}::${size}::${color}`;
}

export function hashPayload(payload: unknown): string {
  const canonical = JSON.stringify(sortKeys(payload));
  return createHash("sha256").update(canonical).digest("hex");
}

function sortKeys(val: unknown): unknown {
  if (Array.isArray(val)) return val.map(sortKeys);
  if (val && typeof val === "object") {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(val as Record<string, unknown>).sort()) {
      out[k] = sortKeys((val as Record<string, unknown>)[k]);
    }
    return out;
  }
  return val;
}

export function projectInventory(
  variants: VariantKeyMeta[],
  events: LedgerEvent[],
): VariantStockProjection[] {
  const map = new Map<string, VariantStockProjection>();
  for (const v of variants) {
    map.set(variantKey(v.sku, v.size, v.color), {
      ...v,
      onHand: 0,
      reserved: 0,
      allocated: 0,
      available: 0,
    });
  }

  for (const e of events) {
    const key = variantKey(e.sku, e.size, e.color);
    const row = map.get(key);
    if (!row) continue;
    row.onHand += e.quantityDelta;
    row.reserved += e.reservedDelta;
    row.allocated += e.allocatedDelta;
    row.available = row.onHand - row.reserved - row.allocated;
  }

  return Array.from(map.values());
}

export interface AppendLedgerInput {
  idempotencyKey: string;
  eventType: LedgerEventType;
  sku: string;
  size: string;
  color: string;
  warehouseBin: string;
  quantityDelta: number;
  reservedDelta?: number;
  allocatedDelta?: number;
  referenceId: string;
  actorRole: TradeRole;
  occurredAtUtc?: string;
}

export function appendLedgerEvent(
  variants: VariantKeyMeta[],
  events: LedgerEvent[],
  input: AppendLedgerInput,
): { event: LedgerEvent; replayed: boolean; projection: VariantStockProjection } {
  if (!input.idempotencyKey || input.idempotencyKey.trim().length < 4) {
    throw new TradeProblemError(
      "ST-1006",
      400,
      "MISSING_IDEMPOTENCY_KEY",
      "A non-empty Idempotency-Key header (min 4 chars) is required.",
    );
  }

  if (!Number.isInteger(input.quantityDelta) || !Number.isInteger(input.reservedDelta ?? 0) || !Number.isInteger(input.allocatedDelta ?? 0)) {
    throw new TradeProblemError(
      "ST-1001",
      422,
      "INVALID_QUANTITY",
      `Ledger deltas must be whole integers for ${input.sku}.`,
    );
  }

  const ts = assertUtcTimestamp(input.occurredAtUtc ?? nowUtc());
  const normalizedPayload = {
    eventType: input.eventType,
    sku: input.sku,
    size: input.size,
    color: input.color,
    quantityDelta: input.quantityDelta,
    reservedDelta: input.reservedDelta ?? 0,
    allocatedDelta: input.allocatedDelta ?? 0,
    referenceId: input.referenceId,
  };
  const payloadHash = hashPayload(normalizedPayload);

  const existing = events.find((e) => e.idempotencyKey === input.idempotencyKey);
  if (existing) {
    if (existing.payloadHash !== payloadHash) {
      throw new TradeProblemError(
        "ST-1007",
        409,
        "IDEMPOTENCY_PAYLOAD_MISMATCH",
        `Idempotency-Key "${input.idempotencyKey}" already used with a different SHA-256 payload.`,
      );
    }
    const proj = projectInventory(variants, events).find(
      (p) => variantKey(p.sku, p.size, p.color) === variantKey(input.sku, input.size, input.color),
    )!;
    return { event: existing, replayed: true, projection: proj };
  }

  const currentProjections = projectInventory(variants, events);
  const target = currentProjections.find(
    (p) => variantKey(p.sku, p.size, p.color) === variantKey(input.sku, input.size, input.color),
  );
  if (!target) {
    throw new TradeProblemError(
      "ST-1001",
      422,
      "INVALID_QUANTITY",
      `Unknown variant ${input.sku} ${input.size} ${input.color}.`,
    );
  }

  const nextOnHand = target.onHand + input.quantityDelta;
  const nextReserved = target.reserved + (input.reservedDelta ?? 0);
  const nextAllocated = target.allocated + (input.allocatedDelta ?? 0);
  const nextAvailable = nextOnHand - nextReserved - nextAllocated;

  if (nextOnHand < 0 || nextReserved < 0 || nextAllocated < 0 || nextAvailable < 0) {
    throw new TradeProblemError(
      "ST-1002",
      422,
      "INSUFFICIENT_AVAILABLE_STOCK",
      `Operation would violate invariant on ${input.sku} (${input.size}/${input.color}): available=${nextAvailable}, onHand=${nextOnHand}, reserved=${nextReserved}, allocated=${nextAllocated}.`,
    );
  }

  const event: LedgerEvent = {
    id: `led_${events.length + 1}_${payloadHash.slice(0, 8)}`,
    idempotencyKey: input.idempotencyKey,
    payloadHash,
    eventType: input.eventType,
    sku: input.sku,
    size: input.size,
    color: input.color,
    warehouseBin: input.warehouseBin,
    quantityDelta: input.quantityDelta,
    reservedDelta: input.reservedDelta ?? 0,
    allocatedDelta: input.allocatedDelta ?? 0,
    referenceId: input.referenceId,
    actorRole: input.actorRole,
    occurredAtUtc: ts,
  };
  events.push(event);

  const updatedProjection: VariantStockProjection = {
    ...target,
    onHand: nextOnHand,
    reserved: nextReserved,
    allocated: nextAllocated,
    available: nextAvailable,
  };
  return { event, replayed: false, projection: updatedProjection };
}
