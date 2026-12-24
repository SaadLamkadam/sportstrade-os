import { NextResponse } from "next/server";
import { generateOrderInvoicePdfBytes } from "@/lib/oss/pdfDocuments";
import { getTradeState } from "@/lib/store/tradeStore";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const state = getTradeState();
  const order = state.orders.find((o) => o.id === id);
  if (!order) {
    return NextResponse.json({ code: "ST-4004", detail: `Order ${id} not found.` }, { status: 404 });
  }
  const bytes = generateOrderInvoicePdfBytes({
    id: order.id,
    invoiceNo: order.invoiceNo,
    shopName: order.shopName,
    customerName: order.customerName,
    taxCode: order.taxCode,
    shippingAddress: order.shippingAddress,
    paymentStatus: order.paymentStatus,
    trackingNo: order.trackingNo,
    subtotalExVatEur: order.subtotalExVatEur,
    vatEur: order.vatEur,
    totalIncVatEur: order.totalIncVatEur,
    lines: order.lines.map((l) => ({
      sku: l.sku,
      size: l.size,
      color: l.color,
      quantity: l.quantity,
      unitPriceEur: l.unitPriceEur,
    })),
  });
  return new NextResponse(Buffer.from(bytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${order.invoiceNo ?? order.id}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
