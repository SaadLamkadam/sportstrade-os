"use client";

import { useEffect, useState } from "react";
import { ErpShell } from "@/components/ErpShell";
import { PageHeaderCard } from "@/components/FormControls";

interface LedgerSnapshot {
  trialBalance: {
    balanced: boolean;
    grandTotalDebitsEur: string;
    grandTotalCreditsEur: string;
    journalCount: number;
    rows: Array<{
      accountCode: string;
      accountName: string;
      accountType: string;
      debitTotalEur: string;
      creditTotalEur: string;
      netEur: string;
    }>;
  };
  journals: Array<{
    id: string;
    referenceId: string;
    description: string;
    totalDebitsEur: string;
    totalCreditsEur: string;
    postedAtUtc: string;
  }>;
}

interface PromoRow {
  id: string;
  code: string;
  title: string;
  kind: string;
  minSubtotalEur: string;
  usedCount: number;
  maxUses: number;
}

interface GiftCardRow {
  code: string;
  source: string;
  initialBalanceEur: string;
  remainingBalanceEur: string;
  active: boolean;
}

export default function FinancePage() {
  const [ledger, setLedger] = useState<LedgerSnapshot | null>(null);
  const [promos, setPromos] = useState<PromoRow[]>([]);
  const [giftCards, setGiftCards] = useState<GiftCardRow[]>([]);

  useEffect(() => {
    void (async () => {
      const [lRes, pRes, gRes] = await Promise.all([
        fetch("/api/v1/finance/ledger"),
        fetch("/api/v1/commerce/promotions"),
        fetch("/api/v1/commerce/gift-cards"),
      ]);
      if (lRes.ok) setLedger((await lRes.json()) as LedgerSnapshot);
      if (pRes.ok) setPromos(((await pRes.json()) as { promotions?: PromoRow[] }).promotions ?? []);
      if (gRes.ok) setGiftCards(((await gRes.json()) as { giftCards?: GiftCardRow[] }).giftCards ?? []);
    })();
  }, []);

  return (
    <ErpShell breadcrumb="Finance & Promos">
      <PageHeaderCard
        title="Double-entry ledger, 3-way match, and promotions"
        description="Real balanced trial balance (debits equal credits), accounting CSV export, promotions, and gift card vouchers."
        secondaryActions={
          <a href="/api/v1/finance/ledger?format=csv" className="btn btn-outline-secondary">
            Export accounting CSV
          </a>
        }
      />

      <section className="row g-3 mb-3" aria-label="Trial balance totals">
        <div className="col-md-4">
          <div className="card shadow-sm p-3">
            <div className="small text-body-secondary">Total Debits</div>
            <div className="fs-4 fw-bold num">EUR {ledger?.trialBalance.grandTotalDebitsEur ?? "0.00"}</div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="card shadow-sm p-3">
            <div className="small text-body-secondary">Total Credits</div>
            <div className="fs-4 fw-bold num">EUR {ledger?.trialBalance.grandTotalCreditsEur ?? "0.00"}</div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="card shadow-sm p-3">
            <div className="small text-body-secondary">Sub-Ledger Status</div>
            <div className="fs-4 fw-bold">{ledger?.trialBalance.balanced ? "BALANCED" : "CHECKING"}</div>
          </div>
        </div>
      </section>

      <section className="card shadow-sm mb-3" aria-label="Finance tabs">
        <div className="card-header bg-body-tertiary pt-2 pb-0 px-3">
          <ul className="nav nav-tabs card-header-tabs" role="tablist">
            <li className="nav-item" role="presentation">
              <button className="nav-link active" id="tb-tab" data-bs-toggle="tab" data-bs-target="#tb-pane" type="button" role="tab" aria-controls="tb-pane" aria-selected="true">
                Trial balance
              </button>
            </li>
            <li className="nav-item" role="presentation">
              <button className="nav-link" id="promos-tab" data-bs-toggle="tab" data-bs-target="#promos-pane" type="button" role="tab" aria-controls="promos-pane" aria-selected="false">
                Promotions &amp; discounts ({promos.length})
              </button>
            </li>
            <li className="nav-item" role="presentation">
              <button className="nav-link" id="gc-tab" data-bs-toggle="tab" data-bs-target="#gc-pane" type="button" role="tab" aria-controls="gc-pane" aria-selected="false">
                Gift cards ({giftCards.length})
              </button>
            </li>
          </ul>
        </div>
        <div className="card-body st-band-workspace tab-content">
          <div className="tab-pane fade show active" id="tb-pane" role="tabpanel" aria-labelledby="tb-tab" tabIndex={0}>
            <div className="table-responsive border rounded">
              <table className="table table-sm table-hover mb-0">
                <caption className="visually-hidden">Double-entry trial balance</caption>
                <thead>
                  <tr>
                    <th scope="col">Code</th>
                    <th scope="col">Account</th>
                    <th scope="col" className="text-end">Debits EUR</th>
                    <th scope="col" className="text-end">Credits EUR</th>
                  </tr>
                </thead>
                <tbody>
                  {(ledger?.trialBalance.rows ?? []).map((r) => (
                    <tr key={r.accountCode}>
                      <td className="num fw-semibold">{r.accountCode}</td>
                      <td>{r.accountName}</td>
                      <td className="num text-end">{r.debitTotalEur}</td>
                      <td className="num text-end">{r.creditTotalEur}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="tab-pane fade" id="promos-pane" role="tabpanel" aria-labelledby="promos-tab" tabIndex={0}>
            <div className="table-responsive border rounded">
              <table className="table table-sm table-hover mb-0">
                <caption className="visually-hidden">Active promotion rules</caption>
                <thead>
                  <tr>
                    <th scope="col">Code</th>
                    <th scope="col">Title</th>
                    <th scope="col">Type</th>
                    <th scope="col" className="text-end">Min Subtotal EUR</th>
                    <th scope="col" className="text-end">Used</th>
                  </tr>
                </thead>
                <tbody>
                  {promos.map((p) => (
                    <tr key={p.id}>
                      <td className="num fw-semibold">{p.code}</td>
                      <td>{p.title}</td>
                      <td className="small">{p.kind}</td>
                      <td className="num text-end">{p.minSubtotalEur}</td>
                      <td className="num text-end">{p.usedCount} / {p.maxUses}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="tab-pane fade" id="gc-pane" role="tabpanel" aria-labelledby="gc-tab" tabIndex={0}>
            <div className="table-responsive border rounded">
              <table className="table table-sm table-hover mb-0">
                <caption className="visually-hidden">Gift card accounts</caption>
                <thead>
                  <tr>
                    <th scope="col">Code</th>
                    <th scope="col">Source</th>
                    <th scope="col" className="text-end">Initial EUR</th>
                    <th scope="col" className="text-end">Remaining EUR</th>
                  </tr>
                </thead>
                <tbody>
                  {giftCards.map((g) => (
                    <tr key={g.code}>
                      <td className="num fw-semibold">{g.code}</td>
                      <td className="small">{g.source}</td>
                      <td className="num text-end">{g.initialBalanceEur}</td>
                      <td className="num text-end">{g.remainingBalanceEur}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>
    </ErpShell>
  );
}
