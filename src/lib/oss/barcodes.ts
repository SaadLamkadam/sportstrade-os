import bwipjs from "bwip-js";

export function renderEan13Svg(ean13: string): string {
  const digits = ean13.replace(/\D/g, "").slice(0, 12).padEnd(12, "0");
  return bwipjs.toSVG({
    bcid: "ean13",
    text: digits,
    scale: 2,
    height: 10,
    includetext: true,
    textxalign: "center",
  });
}

export function renderGs1128CartonSvg(sscc18: string, sku: string, qty: number): string {
  const cleanSscc = sscc18.replace(/\D/g, "").slice(0, 18).padEnd(18, "0");
  try {
    return bwipjs.toSVG({
      bcid: "gs1-128",
      text: `(00)${cleanSscc}(37)${Math.max(1, Math.floor(qty))}`,
      scale: 2,
      height: 11,
      includetext: true,
      textxalign: "center",
    });
  } catch {
    return bwipjs.toSVG({
      bcid: "code128",
      text: `${cleanSscc}-${sku}-${qty}`,
      scale: 2,
      height: 11,
      includetext: true,
      textxalign: "center",
    });
  }
}

export function renderQrSvg(payload: string): string {
  return bwipjs.toSVG({
    bcid: "qrcode",
    text: payload || "SPORTSTRADE-MT",
    scale: 3,
  });
}
