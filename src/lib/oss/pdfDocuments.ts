import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

export interface PdfOrderData {
  id: string;
  invoiceNo?: string | null;
  shopName: string;
  customerName: string;
  taxCode?: string;
  shippingAddress?: string;
  paymentStatus?: string;
  trackingNo?: string | null;
  subtotalExVatEur: string;
  vatEur: string;
  totalIncVatEur: string;
  lines: Array<{
    sku: string;
    size: string;
    color: string;
    quantity: number;
    unitPriceEur: string;
  }>;
}

export interface PdfPoData {
  id: string;
  supplierCode: string;
  containerNo?: string | null;
  status: string;
  lines: Array<{
    sku: string;
    size: string;
    color: string;
    quantity: number;
    unitFobEur: string;
  }>;
}

export interface PdfCreditNoteData {
  creditNoteNo: string;
  rmaId: string;
  orderId: string;
  sku: string;
  size: string;
  color: string;
  quantity: number;
  grade: string;
  unitRefundEur: string;
  totalRefundEur: string;
  issuedAtUtc: string;
}

export function generateOrderInvoicePdfBytes(
  order: PdfOrderData,
  sellerEori = "MT99204100SYNTH",
): Uint8Array {
  const doc = new jsPDF();
  doc.setFontSize(16);
  doc.text("SportsTrade OS - Malta VAT Invoice [SYNTHETIC]", 14, 18);
  doc.setFontSize(10);
  doc.text(`Seller EORI: ${sellerEori}`, 14, 26);
  doc.text(`Invoice: ${order.invoiceNo ?? "PROFORMA"}   Order: ${order.id}`, 14, 32);
  doc.text(`Customer: ${order.customerName} (${order.shopName})`, 14, 38);
  doc.text(`Tax Code: ${order.taxCode ?? "MT_VAT_18"}   Payment: ${order.paymentStatus ?? "UNPAID"}`, 14, 44);
  if (order.shippingAddress) doc.text(`Ship To: ${order.shippingAddress}`, 14, 50);
  if (order.trackingNo) doc.text(`Tracking: ${order.trackingNo}`, 14, 56);

  autoTable(doc, {
    startY: 64,
    head: [["SKU", "Size / Color", "Qty", "Unit EUR", "Line Total EUR"]],
    body: order.lines.map((l) => [
      l.sku,
      `${l.size} / ${l.color}`,
      String(l.quantity),
      l.unitPriceEur,
      (Number(l.unitPriceEur) * l.quantity).toFixed(2),
    ]),
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 110;
  doc.text(`Subtotal (ex VAT): EUR ${order.subtotalExVatEur}`, 130, finalY + 12);
  doc.text(`VAT: EUR ${order.vatEur}`, 130, finalY + 18);
  doc.setFontSize(12);
  doc.text(`Total: EUR ${order.totalIncVatEur}`, 130, finalY + 26);

  return new Uint8Array(doc.output("arraybuffer"));
}

export function generatePurchaseOrderPdfBytes(po: PdfPoData): Uint8Array {
  const doc = new jsPDF();
  doc.setFontSize(16);
  doc.text(`Purchase Order ${po.id} [SYNTHETIC]`, 14, 18);
  doc.setFontSize(10);
  doc.text(`Supplier: ${po.supplierCode}   Status: ${po.status}`, 14, 26);
  if (po.containerNo) doc.text(`Container: ${po.containerNo}`, 14, 32);

  autoTable(doc, {
    startY: 40,
    head: [["SKU", "Size / Color", "Qty", "Unit FOB EUR", "Line Total EUR"]],
    body: po.lines.map((l) => [
      l.sku,
      `${l.size} / ${l.color}`,
      String(l.quantity),
      l.unitFobEur,
      (Number(l.unitFobEur) * l.quantity).toFixed(2),
    ]),
  });

  return new Uint8Array(doc.output("arraybuffer"));
}

export function generateCreditNotePdfBytes(
  cn: PdfCreditNoteData,
  sellerEori = "MT99204100SYNTH",
): Uint8Array {
  const doc = new jsPDF();
  doc.setFontSize(16);
  doc.text("SportsTrade OS - VAT Credit Note [SYNTHETIC]", 14, 18);
  doc.setFontSize(10);
  doc.text(`Seller EORI: ${sellerEori}`, 14, 26);
  doc.text(`Credit Note: ${cn.creditNoteNo}   RMA: ${cn.rmaId}`, 14, 32);
  doc.text(`Original Order: ${cn.orderId}   Issued: ${cn.issuedAtUtc}`, 14, 38);
  doc.text(`Return Grade: ${cn.grade}`, 14, 44);

  autoTable(doc, {
    startY: 54,
    head: [["SKU", "Size / Color", "Qty", "Unit Refund EUR", "Total Credit EUR"]],
    body: [[cn.sku, `${cn.size} / ${cn.color}`, String(cn.quantity), cn.unitRefundEur, cn.totalRefundEur]],
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 96;
  doc.setFontSize(12);
  doc.text(`Total Credit Issued: EUR ${cn.totalRefundEur}`, 120, finalY + 14);

  return new Uint8Array(doc.output("arraybuffer"));
}
