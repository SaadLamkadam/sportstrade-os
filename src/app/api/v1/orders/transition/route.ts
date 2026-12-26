import { handleTradeRoute } from "@/lib/api/http";
import { assertRolePermission } from "@/lib/auth/rbac";
import { resolveRequestRole } from "@/lib/auth/session";
import { TradeProblemError } from "@/lib/domain/errors";
import { buildPublicSnapshot, getTradeState, transitionOmnichannelOrder } from "@/lib/store/tradeStore";
import type { OrderLifecycleEvent } from "@/lib/domain/orderMachine";

export async function POST(req: Request) {
  return handleTradeRoute(req, "orders.transition", async () => {
    const { role } = resolveRequestRole(req, "retailer");
    const body = (await req.json()) as {
      orderId: string;
      event: OrderLifecycleEvent["type"];
      boxCount?: number;
      weightKg?: number;
      carrier?: string;
      trackingNo?: string;
    };

    if (body.event === "APPROVE_ORDER" || body.event === "CANCEL_ORDER") {
      assertRolePermission(role, "orders:approve");
    } else if (body.event === "ISSUE_INVOICE" || body.event === "RECORD_PAYMENT") {
      assertRolePermission(role, "orders:invoice");
    } else {
      assertRolePermission(role, "orders:fulfill");
    }

    const s = getTradeState();
    s.metrics.requestsTotal += 1;

    const res = transitionOmnichannelOrder(role, String(body.orderId), { type: body.event }, {
      boxCount: body.boxCount,
      weightKg: body.weightKg,
      carrier: body.carrier,
      trackingNo: body.trackingNo,
    });
    if (!res.ok) {
      if (res.code === "ST-4004") {
        throw new TradeProblemError("ST-4004", 404, "NOT_FOUND", res.detail ?? "Order not found.");
      }
      if (res.code === "ST-3004") {
        throw new TradeProblemError(
          "ST-3004",
          422,
          "CARRIER_LABEL_REQUIRED",
          res.detail ?? "Carrier label and SSCC-18 are required before marking an order SHIPPED.",
        );
      }
      throw new TradeProblemError(
        res.code || "ST-4009",
        409,
        "INVALID_TRANSITION",
        res.detail ?? "Order transition rejected.",
      );
    }
    return { ...res, snapshot: buildPublicSnapshot(role) };
  });
}
