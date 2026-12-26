import { z } from "zod";
import { handleTradeRoute } from "@/lib/api/http";
import { assertRolePermission } from "@/lib/auth/rbac";
import { resolveRequestRole } from "@/lib/auth/session";
import { appendAuditEntry } from "@/lib/domain/auditObservabilityFlags";
import { assertHazmatCarrierAndBin, resolveArticleWorkflowProfile } from "@/lib/domain/articleWorkflows";
import { TradeProblemError } from "@/lib/domain/errors";
import { buildPublicSnapshot, getTradeState } from "@/lib/store/tradeStore";

const BodySchema = z.object({
  sku: z.string().min(2),
  size: z.string().min(1),
  recommendedZone: z.enum(["A", "B", "C"]),
});

export async function POST(req: Request) {
  return handleTradeRoute(req, "wms.reslot", async () => {
    const { role } = resolveRequestRole(req, "retailer");
    assertRolePermission(role, "wms:pick-pack");
    const parsed = BodySchema.parse(await req.json());
    const s = getTradeState();
    const variantForProfile = s.variants.find((v) => v.sku === parsed.sku && v.size === parsed.size)
      ?? s.variants.find((v) => v.sku === parsed.sku);
    const newBin = `HF-${parsed.recommendedZone}01-09`;
    if (variantForProfile) {
      const profile = resolveArticleWorkflowProfile({
        sku: variantForProfile.sku,
        category: variantForProfile.category,
        hsCode: variantForProfile.hsCode,
        workflowType: variantForProfile.workflowType,
      });
      assertHazmatCarrierAndBin(profile, null, newBin);
    }
    const slot = s.slottingItems.find((x) => x.sku === parsed.sku && x.size === parsed.size);
    if (!slot) {
      throw new TradeProblemError("ST-4004", 404, "SLOT_NOT_FOUND", `Slot item ${parsed.sku} (${parsed.size}) not found.`);
    }
    slot.currentZone = parsed.recommendedZone;
    slot.currentBin = newBin;
    const variant = s.variants.find((v) => v.sku === parsed.sku && v.size === parsed.size);
    if (variant) {
      variant.abcZone = parsed.recommendedZone;
      variant.warehouseBin = newBin;
    }
    appendAuditEntry(s.auditChain, role, "WMS_RESLOT_EXECUTED", `${parsed.sku}-${parsed.size}`, {
      newZone: parsed.recommendedZone,
      newBin,
    });
    return { ok: true, sku: parsed.sku, newBin, snapshot: buildPublicSnapshot(role) };
  });
}
