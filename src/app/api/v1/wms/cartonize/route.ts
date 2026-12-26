import { z } from "zod";
import { handleTradeRoute } from "@/lib/api/http";
import { assertRolePermission } from "@/lib/auth/rbac";
import { resolveRequestRole } from "@/lib/auth/session";
import { resolveArticleWorkflowProfile } from "@/lib/domain/articleWorkflows";
import { cartonizeOrderLines } from "@/lib/domain/posAndCartonization";
import { getTradeState } from "@/lib/store/tradeStore";

const BodySchema = z.object({
  orderId: z.string().optional(),
  lines: z.array(
    z.object({
      sku: z.string().min(2),
      quantity: z.number().int().positive(),
      unitVolumeLiters: z.number().positive().default(4),
      unitWeightKg: z.number().positive().default(0.8),
      isHazmat: z.boolean().default(false),
    }),
  ).optional(),
});

export async function POST(req: Request) {
  return handleTradeRoute(req, "wms.cartonize", async () => {
    const { role } = resolveRequestRole(req, "retailer");
    assertRolePermission(role, "orders:read");
    const parsed = BodySchema.parse(await req.json());
    const state = getTradeState();

    let inputLines = parsed.lines ?? [];
    if (parsed.orderId) {
      const order = state.orders.find((o) => o.id === parsed.orderId);
      if (order) {
        inputLines = order.lines.map((l) => {
          const v = state.variants.find((x) => x.sku === l.sku);
          const profile = resolveArticleWorkflowProfile({
            sku: l.sku,
            category: v?.category,
            hsCode: v?.hsCode,
            workflowType: v?.workflowType,
          });
          return {
            sku: l.sku,
            quantity: l.quantity,
            unitVolumeLiters: 4,
            unitWeightKg: 0.85,
            isHazmat: profile.workflowType === "HAZMAT_PRESSURIZED_LIION",
          };
        });
      }
    }

    const plan = cartonizeOrderLines(inputLines);
    return { ok: true, plan };
  });
}
