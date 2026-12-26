import { NextRequest, NextResponse } from "next/server";
import { resolveWriteRole } from "@/lib/auth/session";
import { buildPublicSnapshot, checkoutShopOrder, getTradeState } from "@/lib/store/tradeStore";

export async function POST(req: NextRequest) {
  const { role } = resolveWriteRole(req);
  const body = (await req.json()) as {
    shopSlug: string;
    customerName: string;
    riskSignal?: "standard" | "bot" | "overdue_b2b";
    lines: Array<{ sku: string; size: string; color: string; quantity: number }>;
  };

  const s = getTradeState();
  s.metrics.requestsTotal += 1;

  const res = await checkoutShopOrder(role, {
    shopSlug: String(body.shopSlug ?? "malta-athletics"),
    customerName: String(body.customerName ?? "Walk-In Customer"),
    riskSignal: body.riskSignal ?? "standard",
    lines: Array.isArray(body.lines) ? body.lines : [],
  });

  if (!res.ok) {
    return NextResponse.json({ ...res, snapshot: buildPublicSnapshot(role) }, { status: 422 });
  }

  return NextResponse.json({ ...res, snapshot: buildPublicSnapshot(role) });
}
