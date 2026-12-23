"use client";

import { useState } from "react";
import { ErpShell } from "@/components/ErpShell";
import { useTrade } from "@/components/TradeProvider";

export default function GovernancePage() {
  const { snap, loading, callApi } = useTrade();
  const [note, setNote] = useState<string | null>(null);
  const [noteWarn, setNoteWarn] = useState(false);

  const checkOrder = async (preset: "normal" | "size-sweep-risk") => {
    const res = await callApi("Check online order safety", "/api/v1/b2c/checkout-screen", {
      method: "POST",
      body: { preset },
    });
    const r = res.result as { decision?: string; riskScore?: number } | undefined;
    if (r?.decision === "BLOCK_HOLD") {
      setNoteWarn(true);
      setNote(`Held for review (risk ${r.riskScore}/100). Looks like a bulk reseller buying 6 sizes with a foreign card.`);
    } else {
      setNoteWarn(false);
      setNote(`Safe to ship! Normal local order (risk ${r?.riskScore ?? 0}/100).`);
    }
  };

  return (
    <ErpShell breadcrumb="Order Safety & Log">
      <div className="vx-page-intro">
        <h1>Store Safety &amp; Activity Log</h1>
        <p>Spot suspicious online orders before shipping. Keep a locked record of every team change.</p>
      </div>

      {note && (
        <div className={`vx-notice ${noteWarn ? "vx-notice-danger" : ""}`} role="status">
          {note}
        </div>
      )}

      <div className="vx-two-col">
        <section className="vx-card" aria-labelledby="fraud-title">
          <h2 id="fraud-title">Online Order Safety Check</h2>
          <p>See how our safety filter scores normal shoppers versus reseller bots.</p>
          <div className="vx-actions">
            <button type="button" className="vx-btn vx-btn-primary" disabled={loading} onClick={() => checkOrder("normal")}>
              Check Local Runner Order
            </button>
            <button type="button" className="vx-btn" disabled={loading} onClick={() => checkOrder("size-sweep-risk")}>
              Check Suspicious Bulk Order
            </button>
          </div>
        </section>

        <section className="vx-card" aria-labelledby="rules-title">
          <h2 id="rules-title">Safety Switches</h2>
          <div className="table-wrap">
            <table className="vx-table">
              <caption>Live switches controlled by managers</caption>
              <thead>
                <tr>
                  <th scope="col">Rule</th>
                  <th scope="col">State</th>
                  <th scope="col">Switch</th>
                </tr>
              </thead>
              <tbody>
                {(snap?.flags ?? []).map((f) => (
                  <tr key={f.key}>
                    <td>{f.key.replaceAll("_", " ")}</td>
                    <td>
                      <span className={`vx-status ${f.enabled ? "vx-status-ok" : "vx-status-warn"}`}>
                        {f.enabled ? "On" : "Off"}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="vx-btn"
                        disabled={loading}
                        onClick={() => callApi(`Switch ${f.key}`, "/api/v1/flags", { method: "POST", body: { key: f.key, enabled: !f.enabled } })}
                      >
                        {f.enabled ? "Turn Off" : "Turn On"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section className="vx-card" aria-labelledby="log-title">
        <h2 id="log-title">Tamper-Proof Activity Log</h2>
        <div className="table-wrap">
          <table className="vx-table">
            <caption>Locked history of team actions</caption>
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Who</th>
                <th scope="col">Action</th>
                <th scope="col">Item</th>
              </tr>
            </thead>
            <tbody>
              {(snap?.auditRecent ?? []).map((a) => (
                <tr key={a.seq}>
                  <td className="num">{a.seq}</td>
                  <td><span className="vx-status">{a.actorRole}</span></td>
                  <td>{a.action.replaceAll("_", " ").toLowerCase()}</td>
                  <td className="mono">{a.entityId}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </ErpShell>
  );
}
