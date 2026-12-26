import { z } from "zod";
import { handleTradeRoute } from "@/lib/api/http";
import { assertRolePermission } from "@/lib/auth/rbac";
import { resolveRequestRole } from "@/lib/auth/session";
import {
  assertArticleReturnGradeAllowed,
  buildArticleGradeDecision,
  resolveArticleWorkflowProfile,
} from "@/lib/domain/articleWorkflows";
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
  hygieneSealIntact: z.boolean().optional(),
});

export async function POST(req: Request) {
  return handleTradeRoute(req, "returns.grade", async () => {
    const { role } = resolveRequestRole(req, "retailer");
    assertRolePermission(role, "returns:grade");
    const parsed = BodySchema.parse(await req.json());
    const state = getTradeState();
    const matchedRma = state.rmas.find((r) => r.id === parsed.rmaNumber);
    const sku = matchedRma?.sku ?? parsed.sku;
    const size = matchedRma?.size ?? parsed.size;
    const color = matchedRma?.color ?? parsed.color;
    const qty = matchedRma?.quantity ?? parsed.quantity;

    const variant = state.variants.find((v) => v.sku.toUpperCase() === sku.toUpperCase()) ?? state.variants[0];
    const profile = resolveArticleWorkflowProfile({
      sku,
      category: variant?.category,
      hsCode: variant?.hsCode,
      workflowType: variant?.workflowType,
    });
    assertArticleReturnGradeAllowed(profile, parsed.grade, { hygieneSealIntact: parsed.hygieneSealIntact });

    const decision = buildArticleGradeDecision(profile, parsed.rmaNumber, parsed.grade, qty, variant.unitLandedCostEur);
    if (matchedRma) {
      matchedRma.status = "GRADED_CLOSED";
      if (parsed.grade !== "GRADE_D_WRITEOFF") {
        matchedRma.grade = parsed.grade;
      }
      matchedRma.creditNoteNo = matchedRma.creditNoteNo ?? `CN-MT-2026-${301 + state.rmas.length}`;
    }

    if (decision.restockToLedger) {
      appendLedgerEvent(state.variants, state.ledgerEvents, {
        idempotencyKey: `rma-${parsed.rmaNumber}-${parsed.grade}-${Date.now()}`,
        eventType: "RETURN_GRADED_RESTOCK",
        sku,
        size,
        color,
        warehouseBin: decision.targetBin,
        quantityDelta: qty,
        referenceId: parsed.rmaNumber,
        actorRole: role,
      });
    }
    if (parsed.grade === "GRADE_B_REFURBISH") {
      creditOutletRefurbPool(qty);
    }
    appendAuditEntry(state.auditChain, role, `RMA_${parsed.grade}`, parsed.rmaNumber, {
      quantity: qty,
      supplierClaimEur: decision.supplierClaimEur,
      refurbishCostEur: decision.refurbishCostEur,
      creditNoteNo: matchedRma?.creditNoteNo ?? null,
    });
    return { decision, rma: matchedRma ?? null, snapshot: buildPublicSnapshot(role) };
  });
}
