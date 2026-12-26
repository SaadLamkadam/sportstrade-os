import { z } from "zod";
import { handleTradeRoute } from "@/lib/api/http";
import { assertRolePermission } from "@/lib/auth/rbac";
import { resolveRequestRole } from "@/lib/auth/session";
import { postBalancedJournalEntry } from "@/lib/domain/accountingThreeWayMatch";
import { appendAuditEntry } from "@/lib/domain/auditObservabilityFlags";
import { nowUtc, TradeProblemError } from "@/lib/domain/errors";
import { appendLedgerEvent, projectInventory } from "@/lib/domain/inventoryLedger";
import { Money } from "@/lib/domain/money";
import { recommendPutawayBin } from "@/lib/domain/posAndCartonization";
import { getParityState } from "@/lib/store/shopifyParityStore";
import { buildPublicSnapshot, getTradeState } from "@/lib/store/tradeStore";

const CountSchema = z.object({
  action: z.literal("cycle_count"),
  sku: z.string().min(2),
  size: z.string().min(1),
  color: z.string().min(1),
  countedOnHand: z.number().int().min(0),
});

const PutawaySchema = z.object({
  action: z.literal("putaway"),
  sku: z.string().min(2),
});

export async function GET() {
  const parity = getParityState();
  const state = getTradeState();
  const putawayGuide = state.variants.map((v) => ({
    sku: v.sku,
    size: v.size,
    color: v.color,
    currentBin: v.warehouseBin,
    recommendedBin: recommendPutawayBin({
      workflowType: v.workflowType as import("@/lib/domain/articleWorkflows").ArticleWorkflowType | undefined,
      abcZone: v.abcZone,
      locationId: v.locationId,
    }),
  }));
  return Response.json({ cycleCounts: parity.cycleCounts, putawayGuide });
}

export async function POST(req: Request) {
  return handleTradeRoute(req, "wms.cycleCount", async () => {
    const raw = (await req.json()) as { action?: string };
    const parity = getParityState();
    const state = getTradeState();
    const { role } = resolveRequestRole(req, "retailer");

    if (raw.action === "putaway") {
      assertRolePermission(role, "wms:pick-pack");
      const parsed = PutawaySchema.parse(raw);
      const v = state.variants.find((x) => x.sku.toUpperCase() === parsed.sku.toUpperCase());
      if (!v) throw new TradeProblemError("ST-4004", 404, "NOT_FOUND", `SKU ${parsed.sku} not found.`);
      return {
        ok: true,
        sku: v.sku,
        recommendedBin: recommendPutawayBin({
          workflowType: v.workflowType as import("@/lib/domain/articleWorkflows").ArticleWorkflowType | undefined,
          abcZone: v.abcZone,
          locationId: v.locationId,
        }),
      };
    }

    assertRolePermission(role, "inventory:write");
    const parsed = CountSchema.parse(raw);
    const inv = projectInventory(state.variants, state.ledgerEvents).find(
      (p) => p.sku === parsed.sku && p.size === parsed.size && p.color === parsed.color,
    );
    if (!inv) {
      throw new TradeProblemError("ST-4004", 404, "NOT_FOUND", `Variant ${parsed.sku} (${parsed.size}) not found.`);
    }

    const variance = parsed.countedOnHand - inv.onHand;
    const ts = nowUtc();
    let ledgerEventId: string | null = null;
    let journalId: string | null = null;

    if (variance !== 0) {
      const evt = appendLedgerEvent(state.variants, state.ledgerEvents, {
        idempotencyKey: `cc-${parsed.sku}-${parsed.size}-${Date.now()}`,
        eventType: "CYCLE_COUNT_ADJUSTED",
        sku: inv.sku,
        size: inv.size,
        color: inv.color,
        warehouseBin: inv.warehouseBin,
        quantityDelta: variance,
        referenceId: `CC-${Date.now().toString(36).toUpperCase()}`,
        actorRole: role,
        occurredAtUtc: ts,
      });
      ledgerEventId = evt.event.id;

      const absVal = Money.parse(inv.unitLandedCostEur).mulInt(Math.abs(variance)).toFixed2();
      const j = postBalancedJournalEntry({
        referenceId: evt.event.referenceId,
        description: `Cycle count variance (${variance}) for ${inv.sku} ${inv.size}`,
        actorRole: role,
        postedAtUtc: ts,
        lines:
          variance < 0
            ? [
                { accountCode: "5100", debitEur: absVal, creditEur: "0.00" },
                { accountCode: "1200", debitEur: "0.00", creditEur: absVal },
              ]
            : [
                { accountCode: "1200", debitEur: absVal, creditEur: "0.00" },
                { accountCode: "5100", debitEur: "0.00", creditEur: absVal },
              ],
      });
      parity.journals.unshift(j);
      journalId = j.id;
    }

    const result = {
      id: `CC-${Date.now().toString(36).toUpperCase()}`,
      sku: inv.sku,
      size: inv.size,
      color: inv.color,
      previousOnHand: inv.onHand,
      countedOnHand: parsed.countedOnHand,
      variance,
      actorRole: role,
      ledgerEventId,
      journalId,
      recordedAtUtc: ts,
    };
    parity.cycleCounts.unshift(result);
    appendAuditEntry(state.auditChain, role, "CYCLE_COUNT_RECORDED", result.id, { sku: inv.sku, variance });
    return { ok: true, result, snapshot: buildPublicSnapshot(role) };
  });
}
