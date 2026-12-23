"use client";

import { useState } from "react";
import { ErpShell } from "@/components/ErpShell";
import { useTrade } from "@/components/TradeProvider";

export default function B2BPage() {
  const { snap, role, loading, callApi } = useTrade();
  const [accountCode, setAccountCode] = useState("RET-MT-01");
  const [volDisc, setVolDisc] = useState("0.08");
  const [note, setNote] = useState<string | null>(null);
  const [noteWarn, setNoteWarn] = useState(false);

  const submitQuote = async () => {
    const res = await callApi("Create wholesale quote", "/api/v1/b2b/quotes", {
      method: "POST",
      body: { accountCode, quantity: 20, volumeDiscountRate: volDisc },
    });
    if (res.code === "ST-2002") {
      setNoteWarn(true);
      setNote("Order paused: This shop has an unpaid bill past 60 days. Finance must review first.");
    } else if (res.code === "ST-2003") {
      setNoteWarn(true);
      setNote("Discount too deep: Profit fell below our 18% safety floor.");
    } else if (res.code === "ST-1013") {
      setNoteWarn(true);
      setNote(`Switch "View as" in the top bar from ${role} to Manager or Retail Shop to create quotes.`);
    } else {
      setNoteWarn(false);
      setNote(`Quote ${String(res.quoteId ?? "")} saved for ${accountCode}.`);
    }
  };

  const approveQuote = async (quoteId: string) => {
    const res = await callApi("Approve low-profit quote", "/api/v1/b2b/quotes/approve", {
      method: "POST",
      body: { quoteId, reason: "Approved by manager for Malta club launch" },
    });
    if (res.code === "ST-1013") {
      setNoteWarn(true);
      setNote("Only a Manager (Admin) can approve discounts below 28%. Change your role in the top bar.");
    } else if (res.approved) {
      setNoteWarn(false);
      setNote(`Approved! Quote ${quoteId} can now ship.`);
    }
  };

  return (
    <ErpShell breadcrumb="Wholesale & Credit">
      <div className="vx-page-intro">
        <h1>Wholesale Orders &amp; Credit</h1>
        <p>Manage bulk orders from partner shops. We pause orders automatically if a shop has old unpaid bills.</p>
      </div>

      {note && (
        <div className={`vx-notice ${noteWarn ? "vx-notice-warn" : ""}`} role="status">
          {note}
        </div>
      )}

      <section className="vx-card" aria-labelledby="shops-title">
        <h2 id="shops-title">Partner Shop Credit Limits</h2>
        <div className="table-wrap">
          <table className="vx-table">
            <caption>Credit limits and overdue bills for retail partners</caption>
            <thead>
              <tr>
                <th scope="col">Shop Name</th>
                <th scope="col">Old Bills (60+ days)</th>
                <th scope="col">Used / Limit</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {(snap?.retailers ?? []).map((r) => (
                <tr key={r.accountCode}>
                  <td><strong>{r.name}</strong></td>
                  <td className="num">EUR {r.exposure.overdue60dPlusEur}</td>
                  <td className="num">EUR {r.exposure.totalExposureEur} / {r.exposure.creditLimitEur}</td>
                  <td>
                    <span className={`vx-status ${r.exposure.onHold ? "vx-status-bad" : "vx-status-ok"}`}>
                      {r.exposure.onHold ? "Paused (Overdue)" : "Good to Order"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="vx-two-col">
        <section className="vx-card" aria-labelledby="quote-form-title">
          <h2 id="quote-form-title">Create New Wholesale Quote</h2>
          <p>Pick a shop and discount rate. Discounts below 28% profit go to the manager queue.</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "1rem", margin: "0.75rem 0" }}>
            <div>
              <label htmlFor="shop-sel" className="field-label">Retail Shop</label>
              <select id="shop-sel" className="vx-select" value={accountCode} onChange={(e) => setAccountCode(e.target.value)}>
                <option value="RET-MT-01">Sliema Pro Sports (Healthy)</option>
                <option value="RET-IT-02">Catania Padel Club (Overdue Bill)</option>
                <option value="RET-MT-03">Gozo Trail &amp; Swim (Healthy)</option>
              </select>
            </div>
            <div>
              <label htmlFor="disc-sel" className="field-label">Bulk Discount</label>
              <select id="disc-sel" className="vx-select" value={volDisc} onChange={(e) => setVolDisc(e.target.value)}>
                <option value="0.06">6% Standard</option>
                <option value="0.10">10% Partner</option>
                <option value="0.22">22% Deep Discount</option>
              </select>
            </div>
          </div>
          <div className="vx-actions">
            <button type="button" className="vx-btn vx-btn-primary" disabled={loading} onClick={submitQuote}>
              Create Wholesale Quote
            </button>
          </div>
        </section>

        <section className="vx-card" aria-labelledby="queue-title">
          <h2 id="queue-title">Quotes Waiting for Approval</h2>
          <div className="table-wrap">
            <table className="vx-table">
              <caption>Recent quotes and profit status</caption>
              <thead>
                <tr>
                  <th scope="col">Quote</th>
                  <th scope="col">Profit %</th>
                  <th scope="col">Status</th>
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {(snap?.quotes ?? []).map((q) => (
                  <tr key={q.id}>
                    <td className="mono">{q.id}</td>
                    <td className="num">{q.pocketMarginPct}%</td>
                    <td>
                      <span className={`vx-status ${q.status === "PENDING_APPROVAL" ? "vx-status-warn" : "vx-status-ok"}`}>
                        {q.status === "PENDING_APPROVAL" ? "Needs OK" : "Approved"}
                      </span>
                    </td>
                    <td>
                      {q.status === "PENDING_APPROVAL" ? (
                        <button type="button" className="vx-btn" disabled={loading} onClick={() => approveQuote(q.id)}>
                          Approve
                        </button>
                      ) : (
                        <span style={{ fontSize: "0.84rem", color: "var(--muted)" }}>Done</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </ErpShell>
  );
}
