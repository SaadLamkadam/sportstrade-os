import { resolveWriteRole } from "@/lib/auth/session";
import { z } from "zod";
import { handleTradeRoute } from "@/lib/api/http";
import { assertRolePermission, } from "@/lib/auth/rbac";
import { appendLedgerEvent } from "@/lib/domain/inventoryLedger";
import { appendAuditEntry } from "@/lib/domain/auditObservabilityFlags";
import { buildPublicSnapshot, getTradeState } from "@/lib/store/tradeStore";

const BodySchema = z.object({
  eventType: z.enum([
    "CONTAINER_RECEIVED",
    "STOCK_RESERVED",
    "RESERVATION_ALLOCATED",
    "WAVE_PICKED",
    "ORDER_SHIPPED",
    "RETURN_GRADED_RESTOCK",
    "CYCLE_COUNT_ADJUSTED",
  ]),
  sku: z.string().min(2),
  size: z.string().min(1),
  color: z.string().min(1),
  warehouseBin: z.string().default("HF-A01-01"),
  quantityDelta: z.number().int().default(0),
  reservedDelta: z.number().int().default(0),
  allocatedDelta: z.number().int().default(0),
  referenceId: z.string().min(2),
  occurredAtUtc: z.string().optional(),
});

export async function POST(req: Request) {
  return handleTradeRoute(req, "inventory.appendEvent", async () => {
    const { role } = resolveWriteRole(req);
    assertRolePermission(role, "inventory:write");
    const idempotencyKey = req.headers.get("idempotency-key") ?? "";
    const parsed = BodySchema.parse(await req.json());
    const state = getTradeState();
    const res = appendLedgerEvent(state.variants, state.ledgerEvents, {
      idempotencyKey,
      actorRole: role,
      ...parsed,
    });
    if (res.replayed) {
      state.metrics.idempotencyReplays += 1;
    } else {
      appendAuditEntry(state.auditChain, role, `LEDGER_${parsed.eventType}`, res.event.id, {
        sku: parsed.sku,
        size: parsed.size,
        idempotencyKey,
      });
    }
    return { replayed: res.replayed, event: res.event, projection: res.projection, snapshot: buildPublicSnapshot(role) };
  });
}
