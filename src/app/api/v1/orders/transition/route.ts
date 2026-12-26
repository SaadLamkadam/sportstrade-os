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
      serialNumbers?: string[];
      customizationSpec?: string;
      customizationQcPassed?: boolean;
      channel?: "B2B" | "B2C";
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
      serialNumbers: body.serialNumbers,
      customizationSpec: body.customizationSpec,
      customizationQcPassed: body.customizationQcPassed,
      channel: body.channel,
    });
    if (!res.ok) {
      if (res.code === "ST-4004") {
        throw new TradeProblemError("ST-4004", 404, "NOT_FOUND", res.detail ?? "Order not found.");
      }
      if (res.code && res.code.startsWith("ST-30")) {
        throw new TradeProblemError(res.code, 422, "ARTICLE_WORKFLOW_GATE", res.detail ?? "Workflow gate blocked transition.");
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
