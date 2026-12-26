import { NextResponse } from "next/server";
import { generatePurchaseOrderPdfBytes } from "@/lib/oss/pdfDocuments";
import { getTradeState } from "@/lib/store/tradeStore";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const s = getTradeState();
  const po = s.purchaseOrders.find((p) => p.id === id);
  if (!po) {
    return NextResponse.json({ code: "ST-4004", detail: `PO ${id} not found.` }, { status: 404 });
  }
  const bytes = generatePurchaseOrderPdfBytes(po);
  return new NextResponse(Buffer.from(bytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${po.id}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
