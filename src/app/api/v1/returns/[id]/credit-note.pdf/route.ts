import { NextResponse } from "next/server";
import { generateCreditNotePdfBytes } from "@/lib/oss/pdfDocuments";
import { getTradeState } from "@/lib/store/tradeStore";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const s = getTradeState();
  const rma = s.rmas.find((r) => r.id === id);
  if (!rma) {
    return NextResponse.json({ code: "ST-4004", detail: `RMA ${id} not found.` }, { status: 404 });
  }
  const order = s.orders.find((o) => o.id === rma.orderId);
  const line = order?.lines.find((l) => l.sku === rma.sku);
  const unitRefund = Number(line?.unitPriceEur ?? 49.0);
  const totalRefund = (unitRefund * rma.quantity).toFixed(2);

  const bytes = generateCreditNotePdfBytes({
    creditNoteNo: rma.creditNoteNo ?? `CN-${rma.id}`,
    rmaId: rma.id,
    orderId: rma.orderId,
    sku: rma.sku,
    size: rma.size,
    color: rma.color,
    quantity: rma.quantity,
    grade: rma.grade ?? rma.status,
    unitRefundEur: unitRefund.toFixed(2),
    totalRefundEur: totalRefund,
    issuedAtUtc: new Date().toISOString(),
  });

  return new NextResponse(Buffer.from(bytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${rma.creditNoteNo ?? rma.id}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
