import { z } from "zod";
import { handleTradeRoute } from "@/lib/api/http";
import { assertRolePermission } from "@/lib/auth/rbac";
import { resolveRequestRole } from "@/lib/auth/session";
import {
  evaluateThreeWayMatch,
  postBalancedJournalEntry,
} from "@/lib/domain/accountingThreeWayMatch";
import { appendAuditEntry } from "@/lib/domain/auditObservabilityFlags";
import { Money } from "@/lib/domain/money";
import { getParityState } from "@/lib/store/shopifyParityStore";
import { getTradeState } from "@/lib/store/tradeStore";

const MatchSchema = z.object({
  poId: z.string().min(3),
  grnId: z.string().optional(),
  supplierInvoiceNo: z.string().min(3),
  orderedQty: z.number().int().positive(),
  receivedGoodQty: z.number().int().min(0),
  poUnitEur: z.string(),
  billedQty: z.number().int().positive(),
  billedUnitEur: z.string(),
  adminOverride: z.boolean().default(false),
});

export async function GET() {
  const parity = getParityState();
  const state = getTradeState();
  return Response.json({
    matches: parity.threeWayMatches,
    purchaseOrders: state.purchaseOrders,
  });
}

export async function POST(req: Request) {
  return handleTradeRoute(req, "finance.threeWayMatch", async () => {
    const { role } = resolveRequestRole(req, "retailer");
    assertRolePermission(role, "finance:manage");
    const parsed = MatchSchema.parse(await req.json());
    const parity = getParityState();
    const state = getTradeState();

    const record = evaluateThreeWayMatch({
      ...parsed,
      adminOverride: parsed.adminOverride && role === "admin",
    });

    const billTotal = Money.parse(parsed.billedUnitEur).mulInt(parsed.billedQty).toFixed2();
    const journal = postBalancedJournalEntry({
      referenceId: record.supplierInvoiceNo,
      description: `3-Way AP Match ${record.id} (${record.poId})`,
      actorRole: role,
      lines: [
        { accountCode: "2100", debitEur: billTotal, creditEur: "0.00" },
        { accountCode: "2150", debitEur: "0.00", creditEur: billTotal },
      ],
    });
    record.journalId = journal.id;
    parity.journals.unshift(journal);
    parity.threeWayMatches.unshift(record);
    appendAuditEntry(state.auditChain, role, "THREE_WAY_MATCH_APPROVED", record.id, { poId: record.poId, billTotal });

    return { ok: true, match: record, journal };
  });
}
