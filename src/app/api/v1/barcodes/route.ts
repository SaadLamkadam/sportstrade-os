import { NextResponse } from "next/server";
import { renderEan13Svg, renderGs1128CartonSvg, renderQrSvg } from "@/lib/oss/barcodes";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const type = url.searchParams.get("type") ?? "ean13";
  const value = url.searchParams.get("value") ?? "5350042100414";
  const sku = url.searchParams.get("sku") ?? "RUN-CARB-01";
  const qty = Math.max(1, Number(url.searchParams.get("qty") ?? 1));

  let svg: string;
  if (type === "gs1-128") {
    svg = renderGs1128CartonSvg(value, sku, qty);
  } else if (type === "qr") {
    svg = renderQrSvg(value);
  } else {
    svg = renderEan13Svg(value);
  }

  return new NextResponse(svg, {
    status: 200,
    headers: {
      "Content-Type": "image/svg+xml",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
