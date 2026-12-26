import { z } from "zod";
import { handleTradeRoute } from "@/lib/api/http";
import { assertRolePermission } from "@/lib/auth/rbac";
import { resolveRequestRole } from "@/lib/auth/session";
import { createTenantApiKey } from "@/lib/domain/customerPortalWebhooks";
import { nowUtc, TradeProblemError } from "@/lib/domain/errors";
import { getParityState } from "@/lib/store/shopifyParityStore";

const CreateSchema = z.object({
  action: z.literal("create"),
  label: z.string().min(2),
  scopes: z.array(z.string()).min(1),
});

const RevokeSchema = z.object({
  action: z.literal("revoke"),
  keyId: z.string().min(3),
});

export async function GET() {
  return Response.json({ apiKeys: getParityState().apiKeys });
}

export async function POST(req: Request) {
  return handleTradeRoute(req, "integrations.apiKeys", async () => {
    const { role } = resolveRequestRole(req, "retailer");
    assertRolePermission(role, "integrations:manage");
    const raw = (await req.json()) as { action?: string };
    const parity = getParityState();

    if (raw.action === "revoke") {
      const parsed = RevokeSchema.parse(raw);
      const found = parity.apiKeys.find((k) => k.id === parsed.keyId);
      if (!found) throw new TradeProblemError("ST-4004", 404, "NOT_FOUND", `API key ${parsed.keyId} not found.`);
      found.revokedAtUtc = nowUtc();
      return { ok: true, apiKey: found };
    }

    const parsed = CreateSchema.parse(raw);
    const created = createTenantApiKey("valletta-imports", parsed.label, parsed.scopes);
    parity.apiKeys.unshift(created.record);
    return { ok: true, oneTimeToken: created.oneTimeToken, apiKey: created.record };
  });
}
