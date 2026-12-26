import { NextRequest } from "next/server";
import { z } from "zod";
import { handleTradeRoute } from "@/lib/api/http";
import { assertRolePermission } from "@/lib/auth/rbac";
import { resolveRequestRole } from "@/lib/auth/session";
import { evaluatePromotions } from "@/lib/domain/promotionsGiftCards";
import { appendAuditEntry } from "@/lib/domain/auditObservabilityFlags";
import { getParityState } from "@/lib/store/shopifyParityStore";
import { getTradeState } from "@/lib/store/tradeStore";

const CreateSchema = z.object({
  action: z.literal("create"),
  code: z.string().min(3).max(32),
  title: z.string().min(3).max(120),
  kind: z.enum(["PERCENTAGE", "FIXED_AMOUNT", "BUY_X_GET_Y", "FREE_SHIPPING"]),
  valuePct: z.number().min(0).max(90).optional(),
  fixedAmountEur: z.string().optional(),
  buyQty: z.number().int().positive().optional(),
  getFreeQty: z.number().int().positive().optional(),
  minSubtotalEur: z.string().default("0.00"),
  stackable: z.boolean().default(true),
  maxUses: z.number().int().positive().default(500),
});

const EvalSchema = z.object({
  action: z.literal("evaluate"),
  channel: z.enum(["B2C_WEB", "CLUB_MICROSHOP", "OUTLET_POS", "B2B_PORTAL"]).default("B2C_WEB"),
  shippingEur: z.string().default("0.00"),
  promoCodes: z.array(z.string()).default([]),
  lines: z.array(z.object({ sku: z.string(), quantity: z.number().int().positive(), unitPriceEur: z.string() })).min(1),
});

export async function GET(req: NextRequest) {
  const parity = getParityState();
  const previewSubtotal = req.nextUrl.searchParams.get("previewSubtotal");
  const codes = (req.nextUrl.searchParams.get("codes") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  let preview = null;
  if (previewSubtotal && codes.length > 0) {
    preview = evaluatePromotions({
      lines: [{ sku: "PREVIEW", quantity: 1, unitPriceEur: previewSubtotal }],
      channel: "B2C_WEB",
      shippingEur: "9.90",
      promoCodes: codes,
      rules: parity.promotions,
    });
  }
  return Response.json({ promotions: parity.promotions, preview });
}

export async function POST(req: Request) {
  return handleTradeRoute(req, "commerce.promotions", async () => {
    const raw = (await req.json()) as { action?: string };
    const parity = getParityState();
    const state = getTradeState();

    if (raw.action === "evaluate") {
      const parsed = EvalSchema.parse(raw);
      const evaluation = evaluatePromotions({
        lines: parsed.lines,
        channel: parsed.channel,
        shippingEur: parsed.shippingEur,
        promoCodes: parsed.promoCodes,
        rules: parity.promotions,
      });
      return { ok: true, evaluation };
    }

    const { role } = resolveRequestRole(req, "retailer");
    assertRolePermission(role, "commerce:promotions");
    const parsed = CreateSchema.parse(raw);
    const rule = {
      id: `PR-${Date.now().toString(36).toUpperCase()}`,
      code: parsed.code.trim().toUpperCase(),
      title: parsed.title.trim(),
      kind: parsed.kind,
      valuePct: parsed.valuePct,
      fixedAmountEur: parsed.fixedAmountEur,
      buyQty: parsed.buyQty,
      getFreeQty: parsed.getFreeQty,
      minSubtotalEur: parsed.minSubtotalEur,
      stackable: parsed.stackable,
      maxUses: parsed.maxUses,
      usedCount: 0,
      startsAtUtc: "2026-01-01T00:00:00.000Z",
      expiresAtUtc: "2028-12-31T23:59:59.000Z",
      active: true,
    };
    parity.promotions.unshift(rule);
    appendAuditEntry(state.auditChain, role, "PROMOTION_CREATED", rule.code, { kind: rule.kind });
    return { ok: true, promotion: rule, promotions: parity.promotions };
  });
}
