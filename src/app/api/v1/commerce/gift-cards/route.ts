import { z } from "zod";
import { handleTradeRoute } from "@/lib/api/http";
import { assertRolePermission } from "@/lib/auth/rbac";
import { resolveRequestRole } from "@/lib/auth/session";
import { issueGiftCard, redeemGiftCard, refundToGiftCard } from "@/lib/domain/promotionsGiftCards";
import { postBalancedJournalEntry } from "@/lib/domain/accountingThreeWayMatch";
import { appendAuditEntry } from "@/lib/domain/auditObservabilityFlags";
import { TradeProblemError } from "@/lib/domain/errors";
import { getParityState } from "@/lib/store/shopifyParityStore";
import { getTradeState } from "@/lib/store/tradeStore";

const IssueSchema = z.object({
  action: z.literal("issue"),
  code: z.string().min(4),
  initialBalanceEur: z.string(),
  issuedToEmail: z.string().email(),
  source: z.enum(["PURCHASED", "RMA_STORE_CREDIT", "GOODWILL"]).default("PURCHASED"),
  linkedRmaId: z.string().optional(),
});

const RedeemSchema = z.object({
  action: z.literal("redeem"),
  code: z.string().min(4),
  amountEur: z.string(),
  referenceId: z.string().min(2),
});

const RefundSchema = z.object({
  action: z.literal("refund_rma"),
  code: z.string().min(4),
  amountEur: z.string(),
  referenceId: z.string().min(2),
});

export async function GET() {
  return Response.json({ giftCards: getParityState().giftCards });
}

export async function POST(req: Request) {
  return handleTradeRoute(req, "commerce.giftCards", async () => {
    const raw = (await req.json()) as { action?: string };
    const parity = getParityState();
    const state = getTradeState();
    const { role } = resolveRequestRole(req, "retailer");

    if (raw.action === "issue") {
      assertRolePermission(role, "commerce:promotions");
      const parsed = IssueSchema.parse(raw);
      const card = issueGiftCard(parsed);
      parity.giftCards.unshift(card);
      const journal = postBalancedJournalEntry({
        referenceId: card.code,
        description: `Issued gift card ${card.code} (${card.source})`,
        actorRole: role,
        lines: [
          { accountCode: card.source === "RMA_STORE_CREDIT" ? "4100" : "1010", debitEur: card.initialBalanceEur, creditEur: "0.00" },
          { accountCode: "2300", debitEur: "0.00", creditEur: card.initialBalanceEur },
        ],
      });
      parity.journals.unshift(journal);
      appendAuditEntry(state.auditChain, role, "GIFT_CARD_ISSUED", card.code, { initialBalanceEur: card.initialBalanceEur });
      return { ok: true, giftCard: card, journal };
    }

    if (raw.action === "redeem") {
      assertRolePermission(role, "shops:checkout");
      const parsed = RedeemSchema.parse(raw);
      const idx = parity.giftCards.findIndex((c) => c.code.toUpperCase() === parsed.code.trim().toUpperCase());
      if (idx === -1) {
        throw new TradeProblemError("ST-3012", 422, "GIFT_CARD_INSUFFICIENT_OR_INACTIVE", `Gift card "${parsed.code}" not found.`);
      }
      const updated = redeemGiftCard(parity.giftCards[idx], parsed.amountEur, parsed.referenceId);
      parity.giftCards[idx] = updated;
      const journal = postBalancedJournalEntry({
        referenceId: parsed.referenceId,
        description: `Redeemed gift card ${updated.code}`,
        actorRole: role,
        lines: [
          { accountCode: "2300", debitEur: parsed.amountEur, creditEur: "0.00" },
          { accountCode: "4000", debitEur: "0.00", creditEur: parsed.amountEur },
        ],
      });
      parity.journals.unshift(journal);
      appendAuditEntry(state.auditChain, role, "GIFT_CARD_REDEEMED", updated.code, { amountEur: parsed.amountEur, referenceId: parsed.referenceId });
      return { ok: true, giftCard: updated, journal };
    }

    assertRolePermission(role, "returns:grade");
    const parsed = RefundSchema.parse(raw);
    const idx = parity.giftCards.findIndex((c) => c.code.toUpperCase() === parsed.code.trim().toUpperCase());
    if (idx === -1) {
      throw new TradeProblemError("ST-3012", 422, "GIFT_CARD_INSUFFICIENT_OR_INACTIVE", `Gift card "${parsed.code}" not found.`);
    }
    const updated = refundToGiftCard(parity.giftCards[idx], parsed.amountEur, parsed.referenceId);
    parity.giftCards[idx] = updated;
    appendAuditEntry(state.auditChain, role, "GIFT_CARD_REFUNDED", updated.code, { amountEur: parsed.amountEur });
    return { ok: true, giftCard: updated };
  });
}
