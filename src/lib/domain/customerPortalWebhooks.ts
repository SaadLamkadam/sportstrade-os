import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { nowUtc } from "./errors";

export interface TenantApiKeyRecord {
  id: string;
  tenantId: string;
  label: string;
  prefix: string;
  tokenHashSha256: string;
  scopes: string[];
  createdAtUtc: string;
  revokedAtUtc: string | null;
}

export interface WebhookSubscriptionRecord {
  id: string;
  url: string;
  events: string[];
  signingSecretPrefix: string;
  active: boolean;
  createdAtUtc: string;
}

export interface WebhookDeliveryReceipt {
  id: string;
  subscriptionId: string;
  event: string;
  url: string;
  signatureHeader: string;
  payloadPreview: string;
  status: "SIGNED_OUTBOX_QUEUED";
  attempts: number;
  createdAtUtc: string;
}

export function createTenantApiKey(
  tenantId: string,
  label: string,
  scopes: string[],
): { oneTimeToken: string; record: TenantApiKeyRecord } {
  const rawSecret = randomBytes(18).toString("hex");
  const oneTimeToken = `st_live_${rawSecret}`;
  const prefix = oneTimeToken.slice(0, 14);
  const tokenHashSha256 = createHash("sha256").update(oneTimeToken).digest("hex");
  return {
    oneTimeToken,
    record: {
      id: `KEY-${Date.now().toString(36).toUpperCase()}`,
      tenantId,
      label: label.trim() || "Integration Key",
      prefix,
      tokenHashSha256,
      scopes,
      createdAtUtc: nowUtc(),
      revokedAtUtc: null,
    },
  };
}

export function signWebhookPayload(payload: string, secret: string): string {
  const mac = createHmac("sha256", secret).update(payload).digest("hex");
  return `sha256=${mac}`;
}

export function verifyWebhookSignature(payload: string, headerValue: string, secret: string): boolean {
  const expected = signWebhookPayload(payload, secret);
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(headerValue, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
