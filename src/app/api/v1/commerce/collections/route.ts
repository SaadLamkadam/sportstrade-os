import { z } from "zod";
import { handleTradeRoute } from "@/lib/api/http";
import { assertRolePermission } from "@/lib/auth/rbac";
import { resolveRequestRole } from "@/lib/auth/session";
import { resolveCollectionSkus } from "@/lib/domain/collectionsBundles";
import { projectInventory } from "@/lib/domain/inventoryLedger";
import { getParityState } from "@/lib/store/shopifyParityStore";
import { getTradeState } from "@/lib/store/tradeStore";

const CreateSchema = z.object({
  slug: z.string().min(2),
  title: z.string().min(2),
  seoDescription: z.string().default(""),
  mode: z.enum(["SMART_CATEGORY", "MANUAL_SKUS"]).default("MANUAL_SKUS"),
  matchCategories: z.array(z.string()).optional(),
  manualSkus: z.array(z.string()).optional(),
  featured: z.boolean().default(false),
});

export async function GET() {
  const parity = getParityState();
  const state = getTradeState();
  const projected = projectInventory(state.variants, state.ledgerEvents);
  const collections = parity.collections.map((c) => {
    const skus = resolveCollectionSkus(c, state.variants);
    const availableUnits = projected
      .filter((p) => skus.includes(p.sku))
      .reduce((sum, p) => sum + p.available, 0);
    return { ...c, skus, availableUnits };
  });
  return Response.json({ collections });
}

export async function POST(req: Request) {
  return handleTradeRoute(req, "commerce.collections", async () => {
    const { role } = resolveRequestRole(req, "retailer");
    assertRolePermission(role, "shops:manage");
    const parsed = CreateSchema.parse(await req.json());
    const parity = getParityState();
    parity.collections.unshift(parsed);
    return { ok: true, collection: parsed, collections: parity.collections };
  });
}
