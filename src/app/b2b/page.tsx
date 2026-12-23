"use client";

import { useState } from "react";
import { TrendingUp } from "lucide-react";
import { ErpShell } from "@/components/ErpShell";
import { useTrade } from "@/components/TradeProvider";

export default function B2BPage() {
  const { snap, loading, callApi } = useTrade();
  const [volDisc, setVolDisc] = useState("0.10");
  const [rebate, setRebate] = useState("0.02");
  const [freightSub, setFreightSub] = useState("2.50");

  return (
    <ErpShell breadcrumb="B2B Wholesale / Credit Exposure & Price Waterfall">
      <div className="bs-panel panel-danger">
        <div className="bs-panel-heading">
          <span>Retailer AR Ageing &amp; Credit Exposure Matrix</span>
          <span className="bs-label label-danger">AR AGEING</span>
        </div>
        <div className="bs-panel-body">
          <div className="table-wrap">
            <table className="bs-table">
              <caption>Southern EU &amp; Malta B2B credit exposure limits [SYNTHETIC]</caption>
              <thead>
                <tr>
                  <th scope="col">Account</th>
                  <th scope="col">Current</th>
                  <th scope="col">1-30d</th>
                  <th scope="col">60d+ Overdue</th>
                  <th scope="col">Exposure / Limit</th>
                  <th scope="col">Util %</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {snap?.retailers.map((r) => (
                  <tr key={r.accountCode} className={r.exposure.onHold ? "row-danger" : "row-success"}>
                    <td><strong>{r.name}</strong></td>
                    <td className="num">{r.arCurrentEur}</td>
                    <td className="num">{r.ar1to30Eur}</td>
                    <td className="num">{r.exposure.overdue60dPlusEur}</td>
                    <td className="num">EUR {r.exposure.totalExposureEur} / {r.exposure.creditLimitEur}</td>
                    <td className="num">{r.exposure.utilizationPct}%</td>
                    <td>
                      <span className={`bs-label ${r.exposure.onHold ? "label-danger" : "label-success"}`}>
                        {r.exposure.onHold ? "HOLD" : "OPEN"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="actions">
            <button
              type="button"
              className="btn btn-bs-primary"
              disabled={loading}
              onClick={() =>
                callApi("Submit healthy B2B quote", "/api/v1/b2b/quotes", {
                  method: "POST",
                  body: {
                    accountCode: "RET-MT-01",
                    quantity: 20,
                    volumeDiscountRate: volDisc,
                    earlySettlementRebateRate: rebate,
                    freightSubsidyEur: freightSub,
                  },
                })
              }
            >
              <TrendingUp size={16} aria-hidden="true" />
              Submit Quote (RET-MT-01)
            </button>
            <button
              type="button"
              className="btn btn-bs-danger"
              disabled={loading}
              onClick={() =>
                callApi("Test credit hold block", "/api/v1/b2b/quotes", {
                  method: "POST",
                  body: { accountCode: "RET-IT-02", quantity: 10 },
                })
              }
            >
              Test Credit Hold (RET-IT-02)
            </button>
          </div>
        </div>
      </div>

      <div className="two-col">
        <div className="bs-panel panel-primary">
          <div className="bs-panel-heading">
            <span>Price Waterfall Simulator</span>
            <span className="mono" style={{ fontSize: "0.74rem" }}>TARGET 28% | FLOOR 18%</span>
          </div>
          <div className="bs-panel-body">
            <div className="bs-progress" aria-label="Price waterfall bar">
              <div className="bs-progress-seg" style={{ width: "61%", background: "#1d5fa7" }}>Landed 61%</div>
              <div className="bs-progress-seg" style={{ width: "14%", background: "#9a4406" }}>Disc 14%</div>
              <div className="bs-progress-seg" style={{ width: "25%", background: "#2b7a3b" }}>Margin 25%</div>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", marginTop: "0.75rem" }}>
              <div>
                <label htmlFor="vol-disc" className="field-label">Volume Discount</label>
                <select id="vol-disc" className="field-input" value={volDisc} onChange={(e) => setVolDisc(e.target.value)}>
                  <option value="0.06">6% (Standard)</option>
                  <option value="0.10">10% (Tier 2)</option>
                  <option value="0.22">22% (Floor Breach Test)</option>
                </select>
              </div>
              <div>
                <label htmlFor="rebate-sel" className="field-label">Early Rebate</label>
                <select id="rebate-sel" className="field-input" value={rebate} onChange={(e) => setRebate(e.target.value)}>
                  <option value="0.01">1%</option>
                  <option value="0.02">2%</option>
                  <option value="0.04">4%</option>
                </select>
              </div>
              <div>
                <label htmlFor="freight-sub" className="field-label">Freight Subsidy (EUR)</label>
                <input id="freight-sub" className="field-input" style={{ width: "6rem" }} value={freightSub} onChange={(e) => setFreightSub(e.target.value)} />
              </div>
            </div>
          </div>
        </div>

        <div className="bs-panel panel-warning">
          <div className="bs-panel-heading">
            <span>Margin Guardrail Approval Queue</span>
            <span className="bs-label label-warning">ADMIN RBAC</span>
          </div>
          <div className="bs-panel-body">
            <div className="table-wrap">
              <table className="bs-table">
                <caption>Quotes requiring margin guardrail approval</caption>
                <thead>
                  <tr>
                    <th scope="col">Quote</th>
                    <th scope="col">Pocket EUR</th>
                    <th scope="col">Margin %</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {snap?.quotes.map((q) => (
                    <tr key={q.id} className={q.status === "PENDING_APPROVAL" ? "row-warning" : "row-success"}>
                      <td className="mono">{q.id}</td>
                      <td className="num">{q.pocketPriceEur}</td>
                      <td className="num">{q.pocketMarginPct}%</td>
                      <td>
                        <span className={`bs-label ${q.status === "PENDING_APPROVAL" ? "label-warning" : "label-success"}`}>
                          {q.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="actions">
              <button
                type="button"
                className="btn btn-bs-success"
                disabled={loading}
                onClick={() =>
                  callApi("Admin margin override approval", "/api/v1/b2b/quotes/approve", {
                    method: "POST",
                    body: { quoteId: "QT-2026-101", reason: "Strategic Malta club launch allocation approved" },
                  })
                }
              >
                Approve QT-2026-101 (admin only)
              </button>
            </div>
          </div>
        </div>
      </div>
    </ErpShell>
  );
}
