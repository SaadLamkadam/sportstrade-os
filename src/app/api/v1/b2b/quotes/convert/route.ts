import { z } from "zod";
import { handleTradeRoute } from "@/lib/api/http";
import { assertRolePermission } from "@/lib/auth/rbac";
import { resolveRequestRole } from "@/lib/auth/session";
import { appendAuditEntry } from "@/lib/domain/auditObservabilityFlags";
import { nowUtc, TradeProblemError } from "@/lib/domain/errors";
import { appendLedgerEvent } from "@/lib/domain/inventoryLedger";
import { buildPublicSnapshot, getTradeState } from "@/lib/store/tradeStore";

const BodySchema = z.object({
  quoteId: z.string().min(3),
});

export async function POST(req: Request) {
  return handleTradeRoute(req, "b2b.quoteConvert", async () => {
    const { role } = resolveRequestRole(req, "retailer");
    assertRolePermission(role, "b2b:quote");
    const parsed = BodySchema.parse(await req.json());
    const s = getTradeState();
    const quote = s.quotes.find((q) => q.id === parsed.quoteId);
    if (!quote) {
      throw new TradeProblemError("ST-4004", 404, "QUOTE_NOT_FOUND", `Quote "${parsed.quoteId}" not found.`);
    }
    if (quote.status !== "AUTO_APPROVED" && quote.status !== "APPROVED_BY_ADMIN") {
      throw new TradeProblemError(
        "ST-4009",
        409,
        "QUOTE_NOT_APPROVED",
        `Quote ${quote.id} must be approved before converting to an order (status: ${quote.status}).`,
      );
    }

    const variant = s.variants.find((v) => v.sku === quote.sku) ?? s.variants[0];
    const orderId = `OMN-2026-${Math.floor(800 + s.orders.length + Math.random() * 150)}`;
    const unitPrice = Number(quote.pocketPriceEur);
    const unitCost = Number(variant.unitLandedCostEur);
    const sub = unitPrice * quote.quantity;
    const margin = (unitPrice - unitCost) * quote.quantity;
    const ts = nowUtc();

    const order = {
      id: orderId,
      shopSlug: "med-b2b-portal",
      shopName: "Mediterranean B2B Portal",
      channel: "B2B_PORTAL" as const,
      customerName: quote.accountCode,
      customerCode: quote.accountCode,
      taxCode: quote.accountCode.includes("-IT-") ? "EU_REVERSE_0" : "MT_VAT_18",
      shippingAddress: "Wholesale Dispatch via Hal Far Dock",
      paymentStatus: "UNPAID" as const,
      pickedLineKeys: [] as string[],
      status: "CONFIRMED" as const,
      lines: [
        {
          sku: variant.sku,
          size: variant.size,
          color: variant.color,
          quantity: quote.quantity,
          unitPriceEur: quote.pocketPriceEur,
          unitCostEur: variant.unitLandedCostEur,
        },
      ],
      totalUnits: quote.quantity,
      subtotalExVatEur: sub.toFixed(2),
      vatEur: "0.00",
      totalIncVatEur: sub.toFixed(2),
      realizedMarginEur: margin.toFixed(2),
      pocketMarginPct: quote.pocketMarginPct,
      firedRules: [`CONVERTED_FROM:${quote.id}`],
      invoiceNo: null,
      createdAtUtc: ts,
    };

    appendLedgerEvent(s.variants, s.ledgerEvents, {
      idempotencyKey: `qt-conv-${quote.id}-${orderId}`,
      eventType: "STOCK_RESERVED",
      sku: variant.sku,
      size: variant.size,
      color: variant.color,
      warehouseBin: variant.warehouseBin,
      quantityDelta: 0,
      reservedDelta: quote.quantity,
      allocatedDelta: 0,
      referenceId: orderId,
      actorRole: role,
      occurredAtUtc: ts,
    });
    s.orders.unshift(order);
    s.pickTasks.push({
      orderId,
      sku: variant.sku,
      size: variant.size,
      color: variant.color,
      qty: quote.quantity,
      warehouseBin: variant.warehouseBin,
      zone: variant.abcZone,
      aisle: 1,
      bay: 2,
    });
    appendAuditEntry(s.auditChain, role, "QUOTE_CONVERTED_TO_ORDER", orderId, { quoteId: quote.id, qty: quote.quantity }, ts);
    return { ok: true, order, snapshot: buildPublicSnapshot(role) };
  });
}
