import { createHmac, timingSafeEqual } from "node:crypto";

export function signWebhookPayload(payloadJson: string, secret: string): string {
  return createHmac("sha256", secret).update(payloadJson).digest("hex");
}

export function verifyWebhookSignature(
  payloadJson: string,
  signatureHex: string,
  secret: string,
): boolean {
  if (!signatureHex || !secret) return false;
  const expected = signWebhookPayload(payloadJson, secret);
  try {
    const a = Buffer.from(expected, "hex");
    const b = Buffer.from(signatureHex, "hex");
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}
