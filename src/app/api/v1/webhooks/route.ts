import { randomBytes } from "node:crypto";
import { z } from "zod";
import { handleTradeRoute } from "@/lib/api/http";
import { assertRolePermission } from "@/lib/auth/rbac";
import { resolveRequestRole } from "@/lib/auth/session";
import { signWebhookPayload } from "@/lib/domain/customerPortalWebhooks";
import { nowUtc } from "@/lib/domain/errors";
import { getParityState } from "@/lib/store/shopifyParityStore";

const SubSchema = z.object({
  action: z.literal("subscribe"),
  url: z.string().url(),
  events: z.array(z.string()).min(1),
});

const DispatchSchema = z.object({
  action: z.literal("dispatch_test"),
  event: z.string().min(2),
  payload: z.record(z.unknown()).default({}),
});

export async function GET() {
  const parity = getParityState();
  return Response.json({
    subscriptions: parity.webhookSubscriptions,
    deliveries: parity.webhookDeliveries,
  });
}

export async function POST(req: Request) {
  return handleTradeRoute(req, "integrations.webhooks", async () => {
    const { role } = resolveRequestRole(req, "retailer");
    assertRolePermission(role, "integrations:manage");
    const raw = (await req.json()) as { action?: string };
    const parity = getParityState();

    if (raw.action === "subscribe") {
      const parsed = SubSchema.parse(raw);
      const sub = {
        id: `WH-${Date.now().toString(36).toUpperCase()}`,
        url: parsed.url,
        events: parsed.events,
        signingSecretPrefix: `whsec_${randomBytes(4).toString("hex")}_`,
        active: true,
        createdAtUtc: nowUtc(),
      };
      parity.webhookSubscriptions.unshift(sub);
      return { ok: true, subscription: sub };
    }

    const parsed = DispatchSchema.parse(raw);
    const bodyText = JSON.stringify({ event: parsed.event, payload: parsed.payload, sentAtUtc: nowUtc() });
    const sig = signWebhookPayload(bodyText, "sportstrade-sandbox-hmac-key");
    const receipts = parity.webhookSubscriptions
      .filter((s) => s.active && s.events.includes(parsed.event))
      .map((s) => ({
        id: `WHD-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 5)}`,
        subscriptionId: s.id,
        event: parsed.event,
        url: s.url,
        signatureHeader: sig,
        payloadPreview: bodyText.slice(0, 140),
        status: "SIGNED_OUTBOX_QUEUED" as const,
        attempts: 1,
        createdAtUtc: nowUtc(),
      }));
    parity.webhookDeliveries.unshift(...receipts);
    return { ok: true, deliveries: receipts };
  });
}
