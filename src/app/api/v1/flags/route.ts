import { resolveWriteRole } from "@/lib/auth/session";
import { z } from "zod";
import { handleTradeRoute } from "@/lib/api/http";
import { assertRolePermission, } from "@/lib/auth/rbac";
import { appendAuditEntry } from "@/lib/domain/auditObservabilityFlags";
import { nowUtc, TradeProblemError } from "@/lib/domain/errors";
import { buildPublicSnapshot, getTradeState } from "@/lib/store/tradeStore";

const BodySchema = z.object({
  key: z.string().min(2),
  enabled: z.boolean(),
});

export async function POST(req: Request) {
  return handleTradeRoute(req, "flags.toggle", async () => {
    const { role } = resolveWriteRole(req);
    assertRolePermission(role, "flags:toggle");
    const parsed = BodySchema.parse(await req.json());
    const state = getTradeState();
    const flag = state.flags.find((f) => f.key === parsed.key);
    if (!flag) {
      throw new TradeProblemError("ST-4004", 404, "NOT_FOUND", `Flag "${parsed.key}" not found.`);
    }
    flag.enabled = parsed.enabled;
    flag.updatedAtUtc = nowUtc();
    appendAuditEntry(state.auditChain, role, "FEATURE_FLAG_UPDATED", flag.key, {
      enabled: flag.enabled,
    });
    return { flag, snapshot: buildPublicSnapshot(role) };
  });
}
