import { handleTradeRoute } from "@/lib/api/http";
import { assertRolePermission } from "@/lib/auth/rbac";
import { resolveRequestRole } from "@/lib/auth/session";
import { TradeProblemError } from "@/lib/domain/errors";
import { buildPublicSnapshot, cloneShop, deleteShop, getTradeState, upsertShop } from "@/lib/store/tradeStore";
import type { ShopChannelType } from "@/lib/domain/policyRulesEngine";

export async function POST(req: Request) {
  return handleTradeRoute(req, "shops.upsert", async () => {
    const { role } = resolveRequestRole(req, "retailer");
    assertRolePermission(role, "shops:manage");
    const body = (await req.json()) as {
      action?: "clone" | "upsert";
      sourceSlug?: string;
      slug?: string;
      name?: string;
      channel?: ShopChannelType;
      discountPct?: number;
      vatRatePct?: number;
      active?: boolean;
      accentHex?: string;
      tagline?: string;
    };
    const s = getTradeState();
    s.metrics.requestsTotal += 1;

    if (body.action === "clone" && body.sourceSlug) {
      const cloned = cloneShop(role, body.sourceSlug);
      return { ok: Boolean(cloned), shop: cloned, snapshot: buildPublicSnapshot(role) };
    }

    const discountPct = Number(body.discountPct ?? 15);
    const vatRatePct = Number(body.vatRatePct ?? 18);
    if (!Number.isFinite(discountPct) || discountPct < 0 || discountPct > 60) {
      throw new TradeProblemError("ST-4002", 422, "VALIDATION_FAILED", "discountPct must be between 0 and 60.");
    }
    if (!Number.isFinite(vatRatePct) || vatRatePct < 0 || vatRatePct > 27) {
      throw new TradeProblemError("ST-4002", 422, "VALIDATION_FAILED", "vatRatePct must be between 0 and 27.");
    }

    const shop = upsertShop(role, {
      slug: String(body.slug ?? "new-club-shop"),
      name: String(body.name ?? "New Club Shop"),
      channel: body.channel ?? "CLUB_MICROSHOP",
      discountPct,
      vatRatePct,
      active: body.active,
      accentHex: body.accentHex,
      tagline: body.tagline,
    });

    return { ok: true, shop, snapshot: buildPublicSnapshot(role) };
  });
}

export async function DELETE(req: Request) {
  return handleTradeRoute(req, "shops.delete", async () => {
    const { role } = resolveRequestRole(req, "retailer");
    assertRolePermission(role, "shops:manage");
    const body = (await req.json()) as { slug?: string };
    if (body.slug) {
      deleteShop(role, body.slug);
    }
    return { ok: true, snapshot: buildPublicSnapshot(role) };
  });
}
