import { resolveWriteRole } from "@/lib/auth/session";
import { z } from "zod";
import { handleTradeRoute } from "@/lib/api/http";
import { assertRolePermission, } from "@/lib/auth/rbac";
import { appendAuditEntry } from "@/lib/domain/auditObservabilityFlags";
import { TradeProblemError } from "@/lib/domain/errors";
import { buildPublicSnapshot, getTradeState } from "@/lib/store/tradeStore";

const BodySchema = z.object({
  quoteId: z.string().min(3),
  reason: z.string().min(5),
});

export async function POST(req: Request) {
  return handleTradeRoute(req, "b2b.approveOverride", async () => {
    const { role } = resolveWriteRole(req);
    assertRolePermission(role, "b2b:approve-override");
    const parsed = BodySchema.parse(await req.json());
    const state = getTradeState();
    const quote = state.quotes.find((q) => q.id === parsed.quoteId);
    if (!quote) {
      throw new TradeProblemError("ST-4004", 404, "NOT_FOUND", `Quote ${parsed.quoteId} not found.`);
    }
    quote.status = "APPROVED_BY_ADMIN";
    quote.approvedByRole = role;
    quote.approvalReason = parsed.reason;
    state.metrics.marginOverrides += 1;
    appendAuditEntry(state.auditChain, role, "MARGIN_GUARDRAIL_APPROVED", quote.id, {
      reason: parsed.reason,
      pocketMarginPct: quote.pocketMarginPct,
    });
    return { approved: true, quote, snapshot: buildPublicSnapshot(role) };
  });
}
