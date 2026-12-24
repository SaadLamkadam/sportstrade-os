"use client";

import { useState } from "react";
import { AlertTriangle, Lock, ShieldCheck, ToggleRight } from "lucide-react";
import { ErpShell } from "@/components/ErpShell";
import { useTrade } from "@/components/TradeProvider";
import { DataGridPagination, DataGridToolbar, exportRowsToCsv } from "@/components/CrudTableControls";
import { canRole } from "@/lib/auth/rbac";

export default function GovernancePage() {
  const { snap, role, loading, callApi } = useTrade();
  const canToggleFlags = canRole(role, "flags:toggle");
  const [note, setNote] = useState<string | null>(null);
  const [noteWarn, setNoteWarn] = useState(false);
  const [logSearch, setLogSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);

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

  const flags = snap?.flags ?? [];
  const activeFlags = flags.filter((f) => f.enabled).length;
  const auditRows = snap?.auditRecent ?? [];
  const filteredAudit = auditRows.filter((a) => {
    const q = logSearch.trim().toLowerCase();
    const matchQ = !q || `${a.action} ${a.entityId} ${a.actorRole}`.toLowerCase().includes(q);
    const matchR = roleFilter === "ALL" || a.actorRole === roleFilter;
    return matchQ && matchR;
  });

  const safePage = Math.min(page, Math.max(1, Math.ceil(filteredAudit.length / pageSize)));
  const pagedAudit = filteredAudit.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <ErpShell breadcrumb="Order Safety & Log">
      <section className="card shadow-sm mb-3 st-band-compact" aria-label="Safety header">
        <div className="row g-3 align-items-center">
          <div className="col-lg-6">
            <h1 className="mb-1">Store Safety &amp; Activity Log</h1>
            <p className="text-body-secondary mb-0">
              Screen risky online orders, flip manager switches, and search the locked audit history.
            </p>
          </div>
          <div className="col-lg-6 d-flex flex-wrap gap-2 justify-content-lg-end">
            <button type="button" className="btn btn-primary" disabled={loading} onClick={() => checkOrder("normal")}>
              Check Local Runner Order
            </button>
            <button type="button" className="btn btn-outline-secondary" disabled={loading} onClick={() => checkOrder("size-sweep-risk")}>
              Check Suspicious Bulk Order
            </button>
          </div>
        </div>
      </section>

      {note && (
        <div className={`alert ${noteWarn ? "alert-warning" : "alert-success"} mb-3`} role="status">
          {note}
        </div>
      )}

      <section className="row g-3 mb-3" aria-label="Safety summary">
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Audit Chain</div>
              <div className="fs-3 fw-bold num">{snap?.kpis.auditChainValid ? "Valid" : "Check"}</div>
              <div className="small text-body-secondary">Hash verified</div>
            </div>
            <span className="st-kpi-icon st-tone-teal" aria-hidden="true"><ShieldCheck size={20} /></span>
          </div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Locked Events</div>
              <div className="fs-3 fw-bold num">{snap?.kpis.auditChainLength ?? auditRows.length}</div>
              <div className="small text-body-secondary">Immutable log</div>
            </div>
            <span className="st-kpi-icon st-tone-cobalt" aria-hidden="true"><Lock size={20} /></span>
          </div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Safety Rules On</div>
              <div className="fs-3 fw-bold num">{activeFlags} / {flags.length}</div>
              <div className="small text-body-secondary">Feature switches</div>
            </div>
            <span className="st-kpi-icon st-tone-cobalt" aria-hidden="true"><ToggleRight size={20} /></span>
          </div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Bots Blocked</div>
              <div className="fs-3 fw-bold num">{snap?.metrics.fraudBlocks ?? 0}</div>
              <div className="small text-body-secondary">This session</div>
            </div>
            <span className="st-kpi-icon st-tone-amber" aria-hidden="true"><AlertTriangle size={20} /></span>
          </div>
        </div>
      </section>

      <section className="row g-3" aria-label="Switches and audit history">
        <div className="col-lg-5">
          <div className="card shadow-sm st-band-workspace h-100">
            <h2 className="mb-1">Safety Switches</h2>
            <p className="small text-body-secondary mb-3">Controlled live by managers.</p>
            <div className="table-responsive border rounded">
              <table className="table table-hover align-middle mb-0">
                <caption className="visually-hidden">Live feature switches</caption>
                <thead>
                  <tr>
                    <th scope="col">Rule</th>
                    <th scope="col">State</th>
                    <th scope="col" className="text-end">Switch</th>
                  </tr>
                </thead>
                <tbody>
                  {flags.map((f) => (
                    <tr key={f.key}>
                      <td className="fw-medium">{f.key.replaceAll("_", " ")}</td>
                      <td>
                        <span className={`st-status ${f.enabled ? "st-tone-teal" : "st-tone-amber"}`}>
                          {f.enabled ? "On" : "Off"}
                        </span>
                      </td>
                      <td className="text-end">
                        {canToggleFlags ? (
                          <button
                            type="button"
                            className="btn btn-outline-secondary btn-sm-table"
                            disabled={loading}
                            onClick={() =>
                              callApi(`Switch ${f.key}`, "/api/v1/flags", {
                                method: "POST",
                                body: { key: f.key, enabled: !f.enabled },
                              })
                            }
                          >
                            {f.enabled ? "Turn Off" : "Turn On"}
                          </button>
                        ) : (
                          <span className="small text-body-secondary">Locked (Admin)</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="col-lg-7">
          <div className="card shadow-sm st-band-workspace h-100">
            <h2 className="mb-1">Tamper-Proof Activity Log</h2>
            <p className="small text-body-secondary mb-3">Search and filter every recorded team action.</p>

            <DataGridToolbar
              searchId="log-search"
              searchLabel="Search log"
              searchValue={logSearch}
              onSearchChange={(val) => {
                setLogSearch(val);
                setPage(1);
              }}
              searchPlaceholder="Try quote or container"
              filters={[
                {
                  id: "log-role-filter",
                  label: "Role",
                  value: roleFilter,
                  onChange: (val) => {
                    setRoleFilter(val);
                    setPage(1);
                  },
                  options: [
                    { value: "ALL", label: "All roles" },
                    { value: "admin", label: "admin" },
                    { value: "buyer", label: "buyer" },
                    { value: "retailer", label: "retailer" },
                    { value: "warehouse", label: "warehouse" },
                    { value: "system", label: "system" },
                  ],
                },
              ]}
              totalShowing={filteredAudit.length}
              totalAll={auditRows.length}
              onExportCsv={() =>
                exportRowsToCsv(
                  "sportstrade-audit-log.csv",
                  ["Seq", "Role", "Action", "Item", "Timestamp UTC"],
                  filteredAudit.map((a) => [a.seq, a.actorRole, a.action, a.entityId, a.timestampUtc]),
                )
              }
            />

            <div className="table-responsive border rounded">
              <table className="table table-hover align-middle mb-0">
                <caption className="visually-hidden">Locked history of team actions</caption>
                <thead>
                  <tr>
                    <th scope="col" className="text-end">#</th>
                    <th scope="col">Who</th>
                    <th scope="col">Action</th>
                    <th scope="col">Item</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedAudit.map((a) => (
                    <tr key={a.seq}>
                      <td className="num text-end">{a.seq}</td>
                      <td><span className="st-status st-tone-cobalt">{a.actorRole}</span></td>
                      <td>{a.action.replaceAll("_", " ").toLowerCase()}</td>
                      <td className="num small">{a.entityId}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <DataGridPagination
              idPrefix="log-page"
              page={safePage}
              pageSize={pageSize}
              total={filteredAudit.length}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
            />
          </div>
        </div>
      </section>
    </ErpShell>
  );
}
