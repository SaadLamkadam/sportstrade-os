import { z } from "zod";
import { handleTradeRoute } from "@/lib/api/http";
import { assertRolePermission } from "@/lib/auth/rbac";
import { resolveRequestRole } from "@/lib/auth/session";
import { createAndAdvanceTransfer, getErgonomicsExtensions } from "@/lib/store/ergonomicsOperations";
import { buildPublicSnapshot } from "@/lib/store/tradeStore";

const CreateSchema = z.object({
  action: z.literal("create"),
  fromLocation: z.enum(["LOC-HAL-FAR", "LOC-SLIEMA-RET", "LOC-OUTLET-QA"]),
  toLocation: z.enum(["LOC-HAL-FAR", "LOC-SLIEMA-RET", "LOC-OUTLET-QA"]),
  sku: z.string().min(2),
  size: z.string().min(1),
  color: z.string().min(1),
  quantity: z.number().int().positive(),
});

const ReceiveSchema = z.object({
  action: z.literal("receive"),
  transferId: z.string().min(4),
});

const BodySchema = z.discriminatedUnion("action", [CreateSchema, ReceiveSchema]);

export async function GET() {
  return Response.json({ transferOrders: getErgonomicsExtensions().transferOrders });
}

export async function POST(req: Request) {
  return handleTradeRoute(req, "inventory.transfer", async () => {
    const { role } = resolveRequestRole(req, "retailer");
    assertRolePermission(role, "inventory:write");
    const parsed = BodySchema.parse(await req.json());
    const transfer = createAndAdvanceTransfer(role, parsed);
    return {
      ok: true,
      transfer,
      transferOrders: getErgonomicsExtensions().transferOrders,
      snapshot: buildPublicSnapshot(role),
    };
  });
}
