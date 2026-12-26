import { z } from "zod";
import { handleTradeRoute } from "@/lib/api/http";
import { assertRolePermission } from "@/lib/auth/rbac";
import { resolveRequestRole } from "@/lib/auth/session";
import { appendAuditEntry } from "@/lib/domain/auditObservabilityFlags";
import { evaluateCreditExposure } from "@/lib/domain/b2bCreditPricing";
import { nowUtc, TradeProblemError } from "@/lib/domain/errors";
import { Money } from "@/lib/domain/money";
import { getParityState } from "@/lib/store/shopifyParityStore";
import { getTradeState } from "@/lib/store/tradeStore";

const CommitSchema = z.object({
  action: z.literal("commit"),
  accountCode: z.string().min(3),
  seasonCode: z.string().min(3),
  lines: z.array(
    z.object({
      sku: z.string().min(2),
      size: z.string().min(1),
      color: z.string().min(1),
      quantity: z.number().int().positive(),
    }),
  ).min(1),
});

const ReleaseSchema = z.object({
  action: z.literal("release_container"),
  containerNo: z.string().min(3),
});

export async function GET() {
  const parity = getParityState();
  return Response.json({ seasonWindows: parity.seasonWindows, prebookCommitments: parity.prebookCommitments });
}

export async function POST(req: Request) {
  return handleTradeRoute(req, "b2b.prebook", async () => {
    const raw = (await req.json()) as { action?: string };
    const parity = getParityState();
    const state = getTradeState();
    const { role } = resolveRequestRole(req, "retailer");

    if (raw.action === "release_container") {
      assertRolePermission(role, "containers:clear");
      const parsed = ReleaseSchema.parse(raw);
      const ts = nowUtc();
      let releasedCount = 0;
      for (const c of parity.prebookCommitments) {
        if (c.linkedContainerNo === parsed.containerNo && c.status === "COMMITTED_AWAITING_VESSEL") {
          c.status = "ALLOCATED_READY_TO_PICK";
          c.releasedAtUtc = ts;
          releasedCount += 1;
        }
      }
      appendAuditEntry(state.auditChain, role, "PREBOOK_CONTAINER_RELEASED", parsed.containerNo, { releasedCount });
      return { ok: true, releasedCount, prebookCommitments: parity.prebookCommitments };
    }

    assertRolePermission(role, "b2b:quote");
    const parsed = CommitSchema.parse(raw);
    const window = parity.seasonWindows.find((w) => w.seasonCode === parsed.seasonCode && w.open);
    if (!window) {
      throw new TradeProblemError("ST-4004", 404, "NOT_FOUND", `Open season window "${parsed.seasonCode}" not found.`);
    }

    const retailer = state.retailers.find((r) => r.accountCode === parsed.accountCode);
    if (retailer) {
      const exp = evaluateCreditExposure(retailer);
      if (exp.onHold && role !== "admin") {
        throw new TradeProblemError("ST-2002", 422, "CREDIT_LIMIT_EXCEEDED", `Account ${parsed.accountCode} is on credit hold.`);
      }
    }

    let subtotal = Money.zero("EUR");
    const pricedLines = parsed.lines.map((l) => {
      const v = state.variants.find((x) => x.sku === l.sku) ?? state.variants[0];
      const unitPrice = Money.parse(v.wholesaleListEur ?? v.msrpExVatEur);
      subtotal = subtotal.add(unitPrice.mulInt(l.quantity));
      return { ...l, unitPriceEur: unitPrice.toFixed2() };
    });
    const deposit = subtotal.mulRate((window.depositPct / 100).toFixed(4));
    const commitment = {
      id: `PBK-${Date.now().toString(36).toUpperCase()}`,
      accountCode: parsed.accountCode,
      seasonCode: window.seasonCode,
      linkedContainerNo: window.linkedContainerNo,
      lines: pricedLines,
      subtotalExVatEur: subtotal.toFixed2(),
      depositRequiredEur: deposit.toFixed2(),
      status: window.linkedContainerNo ? ("COMMITTED_AWAITING_VESSEL" as const) : ("ALLOCATED_READY_TO_PICK" as const),
      createdAtUtc: nowUtc(),
      releasedAtUtc: null,
    };
    parity.prebookCommitments.unshift(commitment);
    appendAuditEntry(state.auditChain, role, "PREBOOK_COMMITTED", commitment.id, { seasonCode: window.seasonCode, subtotalExVatEur: commitment.subtotalExVatEur });
    return { ok: true, commitment, prebookCommitments: parity.prebookCommitments };
  });
}
