import { NextRequest, NextResponse } from "next/server";
import { buildPublicSnapshot, getTradeState, transitionOmnichannelOrder } from "@/lib/store/tradeStore";
import type { OrderLifecycleEvent } from "@/lib/domain/orderMachine";

export async function POST(req: NextRequest) {
  const role = req.headers.get("x-trade-role") || "admin";
  const body = (await req.json()) as { orderId: string; event: OrderLifecycleEvent["type"] };
  if (role === "retailer" && body.event === "APPROVE_ORDER") {
    return NextResponse.json(
      { code: "ST-1013", detail: "Only Manager (Admin) can approve held orders." },
      { status: 403 },
    );
  }

  const s = getTradeState();
  s.metrics.requestsTotal += 1;

  const res = transitionOmnichannelOrder(role, String(body.orderId), { type: body.event });
  if (!res.ok) {
    return NextResponse.json({ ...res, snapshot: buildPublicSnapshot() }, { status: 409 });
  }
  return NextResponse.json({ ...res, snapshot: buildPublicSnapshot() });
}
