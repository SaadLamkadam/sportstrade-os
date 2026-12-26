import { NextRequest } from "next/server";
import { z } from "zod";
import { handleTradeRoute } from "@/lib/api/http";
import { assertRolePermission } from "@/lib/auth/rbac";
import { resolveRequestRole } from "@/lib/auth/session";
import { resolveArticleWorkflowProfile } from "@/lib/domain/articleWorkflows";
import { createOrderRma, getTradeState } from "@/lib/store/tradeStore";

const RmaSchema = z.object({
  orderId: z.string().min(3),
  sku: z.string().min(2),
  size: z.string().min(1),
  color: z.string().min(1),
  quantity: z.number().int().positive(),
  reason: z.string().min(4),
  serialNumber: z.string().optional(),
  refundPreference: z.enum(["ORIGINAL_METHOD", "GIFT_CARD_STORE_CREDIT"]).default("ORIGINAL_METHOD"),
});

export async function GET(req: NextRequest) {
  const orderId = (req.nextUrl.searchParams.get("orderId") ?? "").trim();
  const customerQuery = (req.nextUrl.searchParams.get("customerQuery") ?? "").trim().toLowerCase();
  const state = getTradeState();
  const order = state.orders.find((o) => o.id === orderId);
  if (
    !order ||
    !customerQuery ||
    (!order.customerName.toLowerCase().includes(customerQuery) &&
      !(order.customerCode ?? "").toLowerCase().includes(customerQuery))
  ) {
    return Response.json(
      { code: "ST-4004", status: 404, detail: "No matching order found for that Order ID and customer reference." },
      { status: 404 },
    );
  }

  const returnEligibility = order.lines.map((l) => {
    const v = state.variants.find((x) => x.sku === l.sku);
    const profile = resolveArticleWorkflowProfile({
      sku: l.sku,
      category: v?.category,
      hsCode: v?.hsCode,
      workflowType: v?.workflowType,
    });
    return {
      sku: l.sku,
      size: l.size,
      color: l.color,
      quantity: l.quantity,
      workflowType: profile.workflowType,
      requiresSerialNumber: profile.workflowType === "SERIALIZED_CARBON_GEAR",
      allowBuyerRemorseRma: profile.workflowType !== "BESPOKE_CLUB_CUSTOMIZATION",
      allowGradeARestock: profile.workflowType !== "FEFO_EXPIRY_NUTRITION",
      canReturnNow: ["SHIPPED", "INVOICED", "PAID"].includes(order.status),
    };
  });

  return Response.json({
    order: {
      id: order.id,
      status: order.status,
      shopName: order.shopName,
      customerName: order.customerName,
      carrier: order.carrier ?? null,
      trackingNo: order.trackingNo ?? null,
      sscc18: order.sscc18 ?? null,
      invoiceNo: order.invoiceNo ?? null,
      totalIncVatEur: order.totalIncVatEur,
      createdAtUtc: order.createdAtUtc,
    },
    invoicePdfUrl: `/api/v1/orders/${order.id}/invoice.pdf`,
    returnEligibility,
    existingRmas: state.rmas.filter((r) => r.orderId === order.id),
  });
}

export async function POST(req: Request) {
  return handleTradeRoute(req, "commerce.customerPortal.rma", async () => {
    const { role } = resolveRequestRole(req, "retailer");
    assertRolePermission(role, "returns:request");
    const parsed = RmaSchema.parse(await req.json());
    const rma = createOrderRma(role, parsed);
    return {
      ok: true,
      rma,
      refundPreference: parsed.refundPreference,
    };
  });
}
