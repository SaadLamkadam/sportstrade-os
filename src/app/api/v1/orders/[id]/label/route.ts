import { NextRequest, NextResponse } from "next/server";
import { renderGs1128CartonSvg } from "@/lib/oss/barcodes";
import { getCarrierAdapter } from "@/lib/adapters/carrierAdapter";
import { resolveWriteRole } from "@/lib/auth/session";
import { canRole } from "@/lib/auth/rbac";
import { getTradeState } from "@/lib/store/tradeStore";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { role } = resolveWriteRole(req);
  if (!canRole(role, "wms:pick-pack")) {
    return NextResponse.json(
      { code: "ST-1013", status: 403, detail: `Role "${role}" cannot generate shipping labels.` },
      { status: 403 },
    );
  }
  const { id } = await context.params;
  const s = getTradeState();
  const order = s.orders.find((o) => o.id === id);
  if (!order) {
    return NextResponse.json({ code: "ST-4004", detail: `Order ${id} not found.` }, { status: 404 });
  }
  const adapter = getCarrierAdapter();
  const label = await adapter.createLabel({
    orderId: order.id,
    destinationCountryIso: "MT",
    weightKg: order.packedWeightKg ?? 1.5,
    carrierCode: "DHL_EXPRESS_MT",
  });
  order.carrier = label.carrierCode;
  order.trackingNo = label.trackingNumber;
  order.sscc18 = label.sscc18;
  return NextResponse.json({ ok: true, orderId: order.id, label });
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const s = getTradeState();
  const order = s.orders.find((o) => o.id === id);
  if (!order) {
    return NextResponse.json({ code: "ST-4004", detail: `Order ${id} not found.` }, { status: 404 });
  }
  const sscc = order.sscc18 ?? `053500420000${order.id.replace(/\D/g, "").slice(-6).padStart(6, "0")}`;
  const svg = renderGs1128CartonSvg(sscc, order.lines[0]?.sku ?? "SKU", order.totalUnits);

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>4x6 Label &amp; Packing Slip - ${order.id}</title>
  <style>
    body { font-family: "IBM Plex Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; margin: 0; padding: 16px; color: #0f172a; }
    .label { width: 4in; min-height: 5.5in; border: 2px solid #0f172a; padding: 14px; margin: 0 auto; box-sizing: border-box; }
    .row { display: flex; justify-content: space-between; border-bottom: 1px solid #cbd5e1; padding: 6px 0; font-size: 13px; }
    .big { font-size: 20px; font-weight: 700; }
    .barcode { text-align: center; padding: 12px 0; }
    .barcode svg { max-width: 100%; height: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 8px; }
    th, td { border-bottom: 1px solid #cbd5e1; padding: 4px 2px; text-align: left; }
    th.num, td.num { text-align: right; font-variant-numeric: tabular-nums; }
    .print-bar { text-align: center; margin-bottom: 12px; }
    @media print { .print-bar { display: none; } body { padding: 0; } .label { border: 0; } }
  </style>
</head>
<body>
  <div class="print-bar">
    <button onclick="window.print()" style="padding: 8px 16px; font-size: 14px; cursor: pointer;">Print 4x6 Thermal Label</button>
  </div>
  <div class="label">
    <div class="row"><strong>SPORTSTRADE MALTA [SYNTH]</strong><span>${order.carrier ?? "DHL Express MT"}</span></div>
    <div class="row"><span class="big">${order.id}</span><span>${order.totalUnits} units</span></div>
    <div class="row"><span><strong>Ship To:</strong> ${order.customerName} (${order.shippingAddress ?? "Malta"})</span></div>
    <div class="row"><span><strong>Tracking:</strong> ${order.trackingNo ?? "PENDING"}</span><span><strong>Tax:</strong> ${order.taxCode ?? "MT_VAT_18"}</span></div>
    <div class="barcode">${svg}</div>
    <table>
      <thead><tr><th>SKU</th><th>Size</th><th class="num">Qty</th></tr></thead>
      <tbody>
        ${order.lines.map((l) => `<tr><td>${l.sku}</td><td>${l.size} / ${l.color}</td><td class="num">${l.quantity}</td></tr>`).join("")}
      </tbody>
    </table>
    <div style="margin-top: 10px; font-size: 11px; color: #475569;">From: Hal Far Distribution Centre, Birzebbuga BBG 3000, Malta (EORI MT99204100SYNTH)</div>
  </div>
</body>
</html>`;

  return new NextResponse(html, {
    status: 200,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
}
