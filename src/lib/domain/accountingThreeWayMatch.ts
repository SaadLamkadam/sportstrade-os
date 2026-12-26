import { nowUtc, TradeProblemError } from "./errors";
import { Money } from "./money";

export interface ChartOfAccount {
  code: string;
  name: string;
  type: "ASSET" | "LIABILITY" | "REVENUE" | "CONTRA_REVENUE" | "EXPENSE";
}

export const CHART_OF_ACCOUNTS: ChartOfAccount[] = [
  { code: "1010", name: "Cash & POS Settlement Clearing", type: "ASSET" },
  { code: "1100", name: "Accounts Receivable - Trade & B2B", type: "ASSET" },
  { code: "1200", name: "Finished Goods Inventory (Landed Cost)", type: "ASSET" },
  { code: "2100", name: "GR/IR Goods Received Not Invoiced", type: "LIABILITY" },
  { code: "2150", name: "Accounts Payable - Trade Suppliers", type: "LIABILITY" },
  { code: "2200", name: "Malta VAT Payable / Output", type: "LIABILITY" },
  { code: "2300", name: "Deferred Gift Card & Store Credit Liability", type: "LIABILITY" },
  { code: "4000", name: "Gross Merchandise Sales Revenue", type: "REVENUE" },
  { code: "4100", name: "Sales Returns, Discounts & Allowances", type: "CONTRA_REVENUE" },
  { code: "5000", name: "Cost of Goods Sold - Landed", type: "EXPENSE" },
  { code: "5100", name: "Inventory Shrinkage & Purchase Price Variance", type: "EXPENSE" },
];

export interface JournalLine {
  accountCode: string;
  debitEur: string;
  creditEur: string;
}

export interface JournalEntry {
  id: string;
  referenceId: string;
  description: string;
  actorRole: string;
  lines: JournalLine[];
  totalDebitsEur: string;
  totalCreditsEur: string;
  postedAtUtc: string;
}

export interface ThreeWayMatchRecord {
  id: string;
  poId: string;
  grnId: string | null;
  supplierInvoiceNo: string;
  orderedQty: number;
  receivedGoodQty: number;
  billedQty: number;
  poUnitEur: string;
  billedUnitEur: string;
  priceVariancePct: number;
  status: "APPROVED_FOR_PAYMENT" | "VARIANCE_HOLD";
  journalId: string | null;
  evaluatedAtUtc: string;
}

export function postBalancedJournalEntry(input: {
  referenceId: string;
  description: string;
  actorRole: string;
  lines: JournalLine[];
  postedAtUtc?: string;
}): JournalEntry {
  if (!Array.isArray(input.lines) || input.lines.length < 2) {
    throw new TradeProblemError("ST-3013", 422, "UNBALANCED_JOURNAL_ENTRY", "Journal entry requires at least two lines.");
  }
  let debits = Money.zero("EUR");
  let credits = Money.zero("EUR");
  const normalized: JournalLine[] = input.lines.map((l) => {
    const d = Money.parse(l.debitEur || "0.00");
    const c = Money.parse(l.creditEur || "0.00");
    if (d.units > 0n && c.units > 0n) {
      throw new TradeProblemError("ST-3013", 422, "UNBALANCED_JOURNAL_ENTRY", `Line for account ${l.accountCode} cannot have both debit and credit.`);
    }
    debits = debits.add(d);
    credits = credits.add(c);
    return { accountCode: l.accountCode.trim(), debitEur: d.toFixed2(), creditEur: c.toFixed2() };
  });

  if (debits.units <= 0n || debits.units !== credits.units) {
    throw new TradeProblemError(
      "ST-3013",
      422,
      "UNBALANCED_JOURNAL_ENTRY",
      `Total debits EUR ${debits.toFixed2()} do not equal total credits EUR ${credits.toFixed2()}.`,
    );
  }

  return {
    id: `JRN-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
    referenceId: input.referenceId,
    description: input.description,
    actorRole: input.actorRole,
    lines: normalized,
    totalDebitsEur: debits.toFixed2(),
    totalCreditsEur: credits.toFixed2(),
    postedAtUtc: input.postedAtUtc ?? nowUtc(),
  };
}

export function computeTrialBalance(journals: JournalEntry[]) {
  const byAccount = new Map<string, { debit: Money; credit: Money }>();
  for (const acc of CHART_OF_ACCOUNTS) {
    byAccount.set(acc.code, { debit: Money.zero("EUR"), credit: Money.zero("EUR") });
  }
  let grandDebit = Money.zero("EUR");
  let grandCredit = Money.zero("EUR");

  for (const j of journals) {
    for (const l of j.lines) {
      const slot = byAccount.get(l.accountCode) ?? { debit: Money.zero("EUR"), credit: Money.zero("EUR") };
      const d = Money.parse(l.debitEur);
      const c = Money.parse(l.creditEur);
      slot.debit = slot.debit.add(d);
      slot.credit = slot.credit.add(c);
      byAccount.set(l.accountCode, slot);
      grandDebit = grandDebit.add(d);
      grandCredit = grandCredit.add(c);
    }
  }

  const rows = [...byAccount.entries()].map(([code, v]) => {
    const meta = CHART_OF_ACCOUNTS.find((a) => a.code === code);
    return {
      accountCode: code,
      accountName: meta?.name ?? code,
      accountType: meta?.type ?? "ASSET",
      debitTotalEur: v.debit.toFixed2(),
      creditTotalEur: v.credit.toFixed2(),
      netEur: v.debit.sub(v.credit).toFixed2(),
    };
  });

  return {
    balanced: grandDebit.units === grandCredit.units,
    grandTotalDebitsEur: grandDebit.toFixed2(),
    grandTotalCreditsEur: grandCredit.toFixed2(),
    journalCount: journals.length,
    rows,
  };
}

export function exportJournalsToAccountingCsv(journals: JournalEntry[]): string {
  const header = "journalId,referenceId,accountCode,debitEur,creditEur,description,postedAtUtc";
  const rows: string[] = [header];
  for (const j of journals) {
    for (const l of j.lines) {
      const safeDesc = j.description.replaceAll('"', '""');
      rows.push(`${j.id},${j.referenceId},${l.accountCode},${l.debitEur},${l.creditEur},"${safeDesc}",${j.postedAtUtc}`);
    }
  }
  return rows.join("\n");
}

export function evaluateThreeWayMatch(input: {
  poId: string;
  grnId?: string | null;
  supplierInvoiceNo: string;
  orderedQty: number;
  receivedGoodQty: number;
  poUnitEur: string;
  billedQty: number;
  billedUnitEur: string;
  adminOverride?: boolean;
}): ThreeWayMatchRecord {
  const poUnit = Money.parse(input.poUnitEur);
  const billedUnit = Money.parse(input.billedUnitEur);
  const priceVariancePct =
    poUnit.units > 0n
      ? Math.round(((Number(billedUnit.units) - Number(poUnit.units)) / Number(poUnit.units)) * 10000) / 100
      : 0;
  const qtyExceeded = input.billedQty > input.receivedGoodQty;
  const priceExceeded = Math.abs(priceVariancePct) > 2.0;

  if ((qtyExceeded || priceExceeded) && !input.adminOverride) {
    const reasons: string[] = [];
    if (qtyExceeded) reasons.push(`billed qty ${input.billedQty} > received GRN qty ${input.receivedGoodQty}`);
    if (priceExceeded) reasons.push(`unit price variance ${priceVariancePct}% exceeds 2.0% tolerance`);
    throw new TradeProblemError(
      "ST-3014",
      422,
      "THREE_WAY_MATCH_VARIANCE_HOLD",
      `Supplier invoice ${input.supplierInvoiceNo} held: ${reasons.join("; ")}.`,
    );
  }

  return {
    id: `TWM-${Date.now().toString(36).toUpperCase()}`,
    poId: input.poId,
    grnId: input.grnId ?? null,
    supplierInvoiceNo: input.supplierInvoiceNo,
    orderedQty: input.orderedQty,
    receivedGoodQty: input.receivedGoodQty,
    billedQty: input.billedQty,
    poUnitEur: poUnit.toFixed2(),
    billedUnitEur: billedUnit.toFixed2(),
    priceVariancePct,
    status: "APPROVED_FOR_PAYMENT",
    journalId: null,
    evaluatedAtUtc: nowUtc(),
  };
}
