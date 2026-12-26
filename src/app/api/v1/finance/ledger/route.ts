import { NextRequest } from "next/server";
import { z } from "zod";
import { handleTradeRoute } from "@/lib/api/http";
import { assertRolePermission } from "@/lib/auth/rbac";
import { resolveRequestRole } from "@/lib/auth/session";
import {
  CHART_OF_ACCOUNTS,
  computeTrialBalance,
  exportJournalsToAccountingCsv,
  postBalancedJournalEntry,
} from "@/lib/domain/accountingThreeWayMatch";
import { appendAuditEntry } from "@/lib/domain/auditObservabilityFlags";
import { getParityState } from "@/lib/store/shopifyParityStore";
import { getTradeState } from "@/lib/store/tradeStore";

const JournalSchema = z.object({
  referenceId: z.string().min(2),
  description: z.string().min(3),
  lines: z.array(
    z.object({
      accountCode: z.string().min(3),
      debitEur: z.string(),
      creditEur: z.string(),
    }),
  ).min(2),
});

export async function GET(req: NextRequest) {
  const parity = getParityState();
  const format = req.nextUrl.searchParams.get("format");
  if (format === "csv") {
    return new Response(exportJournalsToAccountingCsv(parity.journals), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="sportstrade-journals.csv"',
      },
    });
  }
  return Response.json({
    chartOfAccounts: CHART_OF_ACCOUNTS,
    journals: parity.journals,
    trialBalance: computeTrialBalance(parity.journals),
  });
}

export async function POST(req: Request) {
  return handleTradeRoute(req, "finance.ledger", async () => {
    const { role } = resolveRequestRole(req, "retailer");
    assertRolePermission(role, "finance:manage");
    const parsed = JournalSchema.parse(await req.json());
    const parity = getParityState();
    const state = getTradeState();
    const journal = postBalancedJournalEntry({
      referenceId: parsed.referenceId,
      description: parsed.description,
      actorRole: role,
      lines: parsed.lines,
    });
    parity.journals.unshift(journal);
    appendAuditEntry(state.auditChain, role, "JOURNAL_POSTED", journal.id, { referenceId: journal.referenceId, totalEur: journal.totalDebitsEur });
    return { ok: true, journal, trialBalance: computeTrialBalance(parity.journals) };
  });
}
