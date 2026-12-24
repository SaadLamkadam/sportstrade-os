import { z } from "zod";
import { handleTradeRoute } from "@/lib/api/http";
import { assertRolePermission, parseRoleHeader } from "@/lib/auth/rbac";
import { gradeReturnItem } from "@/lib/domain/wmsReturns";
import { appendLedgerEvent } from "@/lib/domain/inventoryLedger";
import { appendAuditEntry } from "@/lib/domain/auditObservabilityFlags";
import { buildPublicSnapshot, creditOutletRefurbPool, getTradeState } from "@/lib/store/tradeStore";

const BodySchema = z.object({
  rmaNumber: z.string().default("RMA-2026-771"),
  sku: z.string().default("RUN-CARB-01"),
  size: z.string().default("EU 42"),
  color: z.string().default("Harbor Teal"),
  quantity: z.number().int().positive().default(2),
  grade: z.enum(["GRADE_A_RESTOCK", "GRADE_B_REFURBISH", "GRADE_C_DEFECT_CLAIM", "GRADE_D_WRITEOFF"]),
});

export async function POST(req: Request) {
  return handleTradeRoute(req, "returns.grade", async () => {
    const role = parseRoleHeader(req.headers.get("x-trade-role"));
    assertRolePermission(role, "returns:grade");
    const parsed = BodySchema.parse(await req.json());
    const state = getTradeState();
    const decision = gradeReturnItem(parsed.rmaNumber, parsed.grade, parsed.quantity, "58.40");
    if (decision.restockToLedger) {
      appendLedgerEvent(state.variants, state.ledgerEvents, {
        idempotencyKey: `rma-${parsed.rmaNumber}-${parsed.grade}-${Date.now()}`,
        eventType: "RETURN_GRADED_RESTOCK",
        sku: parsed.sku,
        size: parsed.size,
        color: parsed.color,
        warehouseBin: decision.targetBin,
        quantityDelta: parsed.quantity,
        referenceId: parsed.rmaNumber,
        actorRole: role,
      });
    }
    if (parsed.grade === "GRADE_B_REFURBISH") {
      creditOutletRefurbPool(parsed.quantity);
    }
    appendAuditEntry(state.auditChain, role, `RMA_${parsed.grade}`, parsed.rmaNumber, {
      quantity: parsed.quantity,
      supplierClaimEur: decision.supplierClaimEur,
      refurbishCostEur: decision.refurbishCostEur,
    });
    return { decision, snapshot: buildPublicSnapshot() };
  });
}
