import { z } from "zod";
import { handleTradeRoute } from "@/lib/api/http";
import { assertRolePermission } from "@/lib/auth/rbac";
import { resolveRequestRole } from "@/lib/auth/session";
import { quoteB2bPriceListLine } from "@/lib/domain/b2bPriceListsSeasons";
import { TradeProblemError } from "@/lib/domain/errors";
import { getParityState } from "@/lib/store/shopifyParityStore";
import { getTradeState } from "@/lib/store/tradeStore";

const QuoteSchema = z.object({
  action: z.literal("quote"),
  priceListId: z.string().min(2),
  sku: z.string().min(2),
  quantity: z.number().int().positive(),
  adminMarginOverride: z.boolean().default(false),
});

const CreateSchema = z.object({
  action: z.literal("create_list"),
  id: z.string().min(3),
  name: z.string().min(3),
  assignedAccountCodes: z.array(z.string()).default([]),
  tierBreaks: z.array(z.object({ minQty: z.number().int().positive(), discountOffWholesalePct: z.number().min(0).max(70) })).min(1),
  hardMarginFloorPct: z.number().min(0).max(50).default(18),
});

export async function GET() {
  return Response.json({ priceLists: getParityState().priceLists });
}

export async function POST(req: Request) {
  return handleTradeRoute(req, "b2b.priceLists", async () => {
    const raw = (await req.json()) as { action?: string };
    const parity = getParityState();
    const state = getTradeState();
    const { role } = resolveRequestRole(req, "retailer");

    if (raw.action === "create_list") {
      assertRolePermission(role, "b2b:approve-override");
      const parsed = CreateSchema.parse(raw);
      parity.priceLists.unshift({ ...parsed, currency: "EUR" });
      return { ok: true, priceLists: parity.priceLists };
    }

    assertRolePermission(role, "b2b:quote");
    const parsed = QuoteSchema.parse(raw);
    const list = parity.priceLists.find((p) => p.id === parsed.priceListId);
    if (!list) {
      throw new TradeProblemError("ST-4004", 404, "NOT_FOUND", `Price list "${parsed.priceListId}" not found.`);
    }
    const variant = state.variants.find((v) => v.sku.toUpperCase() === parsed.sku.toUpperCase()) ?? state.variants[0];
    const quote = quoteB2bPriceListLine({
      priceList: list,
      wholesaleListEur: variant.wholesaleListEur ?? variant.msrpExVatEur,
      unitLandedCostEur: variant.unitLandedCostEur,
      quantity: parsed.quantity,
      adminMarginOverride: parsed.adminMarginOverride && role === "admin",
    });
    return { ok: true, quote };
  });
}
