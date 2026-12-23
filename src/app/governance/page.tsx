"use client";

import { AlertTriangle, ShieldCheck } from "lucide-react";
import { ErpShell } from "@/components/ErpShell";
import { useTrade } from "@/components/TradeProvider";

export default function GovernancePage() {
  const { snap, loading, callApi } = useTrade();

  return (
    <ErpShell breadcrumb="Governance & Security / B2C Fraud, Flags & Audit Chain">
      <div className="two-col">
        <div className="bs-panel panel-danger">
          <div className="bs-panel-heading">
            <span>B2C Fraud &amp; Chargeback Risk Shield</span>
            <span className="bs-label label-danger">RISK SCORER</span>
          </div>
          <div className="bs-panel-body">
            <p>Deterministic risk scoring detects IP/BIN mismatches, velocity spikes, freight forwarders, and multi-size footwear sweeps.</p>
            <div className="actions">
              <button
                type="button"
                className="btn btn-bs-success"
                disabled={loading}
                onClick={() =>
                  callApi("Screen normal Malta B2C order", "/api/v1/b2c/checkout-screen", {
                    method: "POST",
                    body: { preset: "normal" },
                  })
                }
              >
                Screen Normal Order (APPROVE)
              </button>
              <button
                type="button"
                className="btn btn-bs-danger"
                disabled={loading}
                onClick={() =>
                  callApi("Screen size-sweep fraud order", "/api/v1/b2c/checkout-screen", {
                    method: "POST",
                    body: { preset: "size-sweep-risk" },
                  })
                }
              >
                <AlertTriangle size={16} aria-hidden="true" />
                Screen Risk Order (BLOCK)
              </button>
            </div>
          </div>
        </div>

        <div className="bs-panel panel-info">
          <div className="bs-panel-heading">
            <span>Runtime Feature Flags (Admin-Audited)</span>
            <span className="bs-label label-primary">FLAGS</span>
          </div>
          <div className="bs-panel-body">
            <div className="table-wrap">
              <table className="bs-table">
                <caption>Role-targeted feature flags with audit trail</caption>
                <thead>
                  <tr>
                    <th scope="col">Flag</th>
                    <th scope="col">State</th>
                    <th scope="col">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {(snap?.flags ?? []).map((f) => (
                    <tr key={f.key} className={f.enabled ? "row-success" : "row-warning"}>
                      <td className="mono">{f.key}</td>
                      <td>
                        <span className={`bs-label ${f.enabled ? "label-success" : "label-warning"}`}>
                          {f.enabled ? "ON" : "OFF"}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn"
                          disabled={loading}
                          onClick={() =>
                            callApi(`Toggle ${f.key}`, "/api/v1/flags", {
                              method: "POST",
                              body: { key: f.key, enabled: !f.enabled },
                            })
                          }
                        >
                          Toggle
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <div className="bs-panel panel-primary">
        <div className="bs-panel-heading">
          <span>Immutable SHA-256 Audit Chain &amp; Observability Metrics</span>
          <span className="bs-label label-success">{snap?.kpis.auditChainValid ? "VERIFIED" : "CHECK"}</span>
        </div>
        <div className="bs-panel-body">
          <div className="actions" style={{ marginTop: 0, marginBottom: "0.9rem" }}>
            <button
              type="button"
              className="btn btn-bs-primary"
              disabled={loading}
              onClick={() => callApi("Verify SHA-256 audit chain", "/api/v1/audit/verify")}
            >
              <ShieldCheck size={16} aria-hidden="true" />
              Verify Full SHA-256 Audit Chain
            </button>
            <button
              type="button"
              className="btn btn-bs-info"
              disabled={loading}
              onClick={() => callApi("Fetch observability metrics & traces", "/api/v1/observability")}
            >
              Inspect Metrics &amp; Trace Spans
            </button>
          </div>
          <div className="table-wrap">
            <table className="bs-table">
              <caption>Recent append-only audit log entries</caption>
              <thead>
                <tr>
                  <th scope="col">Seq</th>
                  <th scope="col">UTC Timestamp</th>
                  <th scope="col">Role</th>
                  <th scope="col">Action</th>
                  <th scope="col">Entity</th>
                  <th scope="col">Entry SHA-256</th>
                </tr>
              </thead>
              <tbody>
                {(snap?.auditRecent ?? []).map((a) => (
                  <tr key={a.seq}>
                    <td className="num">{a.seq}</td>
                    <td className="mono">{a.timestampUtc}</td>
                    <td><span className="bs-label label-info">{a.actorRole}</span></td>
                    <td className="mono">{a.action}</td>
                    <td className="mono">{a.entityId}</td>
                    <td className="mono">{a.entryHash.slice(0, 14)}...</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </ErpShell>
  );
}
