import { z } from "zod";
import { handleTradeRoute } from "@/lib/api/http";
import { assertRolePermission } from "@/lib/auth/rbac";
import { resolveRequestRole } from "@/lib/auth/session";
import { buildPublicSnapshot, createOrderRma } from "@/lib/store/tradeStore";

const BodySchema = z.object({
  orderId: z.string().min(4),
  sku: z.string().min(2),
  size: z.string().min(1),
  color: z.string().min(1),
  quantity: z.number().int().positive(),
  reason: z.string().min(4),
  serialNumber: z.string().optional(),
});

export async function POST(req: Request) {
  return handleTradeRoute(req, "returns.request", async () => {
    const { role } = resolveRequestRole(req, "retailer");
    assertRolePermission(role, "returns:request");
    const parsed = BodySchema.parse(await req.json());
    const rma = createOrderRma(role, parsed);
    return { ok: true, rma, snapshot: buildPublicSnapshot(role) };
  });
}
