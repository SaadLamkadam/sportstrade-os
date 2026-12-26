import { z } from "zod";
import { handleTradeRoute } from "@/lib/api/http";
import { assertRolePermission } from "@/lib/auth/rbac";
import { resolveRequestRole } from "@/lib/auth/session";
import { upsertSizeMatrixBatch } from "@/lib/store/ergonomicsOperations";
import { buildPublicSnapshot } from "@/lib/store/tradeStore";

const MatrixSchema = z.object({
  sku: z.string().min(3),
  title: z.string().min(2),
  category: z.string().default("Footwear"),
  color: z.string().min(2),
  warehouseBinPrefix: z.string().default("HF-A01"),
  abcZone: z.enum(["A", "B", "C"]).default("A"),
  msrpExVatEur: z.string().default("149.00"),
  unitLandedCostEur: z.string().optional(),
  expectedVersion: z.number().int().optional(),
  sizeQuantities: z.array(
    z.object({
      size: z.string().min(1),
      quantity: z.number().int().min(0),
    }),
  ),
});

export async function POST(req: Request) {
  return handleTradeRoute(req, "inventory.matrix", async () => {
    const { role } = resolveRequestRole(req, "retailer");
    assertRolePermission(role, "inventory:write");
    const parsed = MatrixSchema.parse(await req.json());
    const result = upsertSizeMatrixBatch(role, parsed);
    return { ok: true, result, snapshot: buildPublicSnapshot(role) };
  });
}
