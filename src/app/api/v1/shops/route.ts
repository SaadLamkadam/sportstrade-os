import { NextRequest, NextResponse } from "next/server";
import { buildPublicSnapshot, cloneShop, deleteShop, getTradeState, upsertShop } from "@/lib/store/tradeStore";
import type { ShopChannelType } from "@/lib/domain/policyRulesEngine";

export async function POST(req: NextRequest) {
  const role = req.headers.get("x-trade-role") || "admin";
  if (role === "retailer") {
    return NextResponse.json({ code: "ST-1013", detail: "Only managers can create or modify shops." }, { status: 403 });
  }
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
    return NextResponse.json({ ok: Boolean(cloned), shop: cloned, snapshot: buildPublicSnapshot() });
  }

  const shop = upsertShop(role, {
    slug: String(body.slug ?? "new-club-shop"),
    name: String(body.name ?? "New Club Shop"),
    channel: body.channel ?? "CLUB_MICROSHOP",
    discountPct: Number(body.discountPct ?? 15),
    vatRatePct: Number(body.vatRatePct ?? 18),
    active: body.active,
    accentHex: body.accentHex,
    tagline: body.tagline,
  });

  return NextResponse.json({ ok: true, shop, snapshot: buildPublicSnapshot() });
}

export async function DELETE(req: NextRequest) {
  const role = req.headers.get("x-trade-role") || "admin";
  if (role !== "admin") {
    return NextResponse.json({ code: "ST-1013", detail: "Only Manager (Admin) can delete a shop." }, { status: 403 });
  }
  const body = (await req.json()) as { slug?: string };
  if (body.slug) {
    deleteShop(role, body.slug);
  }
  return NextResponse.json({ ok: true, snapshot: buildPublicSnapshot() });
}
