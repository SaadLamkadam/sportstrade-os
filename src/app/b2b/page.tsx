"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, FileCheck, Plus, Store } from "lucide-react";
import { ErpShell } from "@/components/ErpShell";
import { useTrade } from "@/components/TradeProvider";
import { CrudModal, DataGridToolbar, exportRowsToCsv } from "@/components/CrudTableControls";
import { canRole } from "@/lib/auth/rbac";

export default function B2BPage() {
  const { snap, role, loading, callApi } = useTrade();
  const canQuote = canRole(role, "b2b:quote");
  const canApproveOverride = canRole(role, "b2b:approve-override");
  const isRetailer = role === "retailer";
  const [accountCode, setAccountCode] = useState("RET-MT-01");
  const [volDisc, setVolDisc] = useState("0.08");
  const [note, setNote] = useState<string | null>(null);
  const [noteWarn, setNoteWarn] = useState(false);
  const [quoteSearch, setQuoteSearch] = useState("");
  const [quoteStatus, setQuoteStatus] = useState("ALL");
  const [shopSearch, setShopSearch] = useState("");
  const [editOpen, setEditOpen] = useState(false);
  const [editQuote, setEditQuote] = useState({ id: "", quantity: 20, pocketPriceEur: "77.50", pocketMarginPct: 24.65 });

  const quotes = snap?.quotes ?? [];
  const retailers = snap?.retailers ?? [];
  const creditHolds = retailers.filter((r) => r.exposure.onHold).length;
  const pendingCount = quotes.filter((q) => q.status === "PENDING_APPROVAL").length;
  const approvedCount = quotes.filter((q) => q.status !== "PENDING_APPROVAL").length;

  const filteredQuotes = quotes.filter((q) => {
    const query = quoteSearch.trim().toLowerCase();
    const matchQ = !query || `${q.id} ${q.accountCode} ${q.sku}`.toLowerCase().includes(query);
    const matchS =
      quoteStatus === "ALL" ||
      (quoteStatus === "PENDING" && q.status === "PENDING_APPROVAL") ||
      (quoteStatus === "APPROVED" && q.status !== "PENDING_APPROVAL");
    return matchQ && matchS;
  });

  const filteredShops = retailers.filter((r) => {
    const query = shopSearch.trim().toLowerCase();
    return !query || `${r.name} ${r.accountCode} ${r.country}`.toLowerCase().includes(query);
  });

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
      setNote(`Switch "Viewing role" in the top bar from ${role} to Manager or Retail Shop to create quotes.`);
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

  const saveEditQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    await callApi("Update quote", "/api/v1/records", {
      method: "PATCH",
      body: {
        entity: "quotes",
        data: {
          id: editQuote.id,
          quantity: Number(editQuote.quantity),
          pocketPriceEur: editQuote.pocketPriceEur,
          pocketMarginPct: Number(editQuote.pocketMarginPct),
        },
      },
    });
    setNoteWarn(false);
    setNote(`Updated quote ${editQuote.id}.`);
    setEditOpen(false);
  };

  const deleteQuoteRow = async (id: string) => {
    await callApi("Delete quote", "/api/v1/records", {
      method: "DELETE",
      body: { entity: "quotes", data: { id } },
    });
    setNoteWarn(false);
    setNote(`Removed quote ${id}.`);
  };

  return (
    <ErpShell breadcrumb="Wholesale & Credit">
      <section className="card shadow-sm mb-3 st-band-compact" aria-label="Wholesale header">
        <div className="row g-3 align-items-center">
          <div className="col-lg-8">
            <h1 className="mb-1">Wholesale Orders &amp; Credit</h1>
            <p className="text-body-secondary mb-0">
              Create, edit, approve, or remove partner shop quotes. Overdue accounts pause automatically.
            </p>
          </div>
          <div className="col-lg-4 d-flex flex-wrap gap-2 justify-content-lg-end">
            <button type="button" className="btn btn-primary" disabled={loading} onClick={submitQuote}>
              <Plus size={16} aria-hidden="true" />
              <span>Create Wholesale Quote</span>
            </button>
          </div>
        </div>
      </section>

      {note && (
        <div className={`alert ${noteWarn ? "alert-warning" : "alert-success"} mb-3`} role="status">
          {note}
        </div>
      )}

      <section className="row g-3 mb-3" aria-label="Wholesale summary">
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Partner Shops</div>
              <div className="fs-3 fw-bold num">{retailers.length}</div>
              <div className="small text-body-secondary">Active accounts</div>
            </div>
            <span className="st-kpi-icon st-tone-cobalt" aria-hidden="true"><Store size={20} /></span>
          </div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Credit Holds</div>
              <div className="fs-3 fw-bold num">{creditHolds}</div>
              <div className="small text-body-secondary">Overdue 60+ days</div>
            </div>
            <span className="st-kpi-icon st-tone-amber" aria-hidden="true"><AlertTriangle size={20} /></span>
          </div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Needs Approval</div>
              <div className="fs-3 fw-bold num">{pendingCount}</div>
              <div className="small text-body-secondary">Below 28% margin</div>
            </div>
            <span className="st-kpi-icon st-tone-amber" aria-hidden="true"><FileCheck size={20} /></span>
          </div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Approved Quotes</div>
              <div className="fs-3 fw-bold num">{approvedCount}</div>
              <div className="small text-body-secondary">Ready to ship</div>
            </div>
            <span className="st-kpi-icon st-tone-teal" aria-hidden="true"><CheckCircle2 size={20} /></span>
          </div>
        </div>
      </section>

      <section className="card shadow-sm" aria-label="Wholesale workspace">
        <div className="card-header bg-body-tertiary pt-2 pb-0 px-3">
          <ul className="nav nav-tabs card-header-tabs" role="tablist">
            <li className="nav-item" role="presentation">
              <button className="nav-link active" id="quotes-tab" data-bs-toggle="tab" data-bs-target="#quotes-pane" type="button" role="tab" aria-controls="quotes-pane" aria-selected="true">
                Wholesale Quotes
              </button>
            </li>
            <li className="nav-item" role="presentation">
              <button className="nav-link" id="shops-tab" data-bs-toggle="tab" data-bs-target="#shops-pane" type="button" role="tab" aria-controls="shops-pane" aria-selected="false">
                Partner Credit Limits
              </button>
            </li>
          </ul>
        </div>

        <div className="card-body st-band-workspace tab-content">
          <div className="tab-pane fade show active" id="quotes-pane" role="tabpanel" aria-labelledby="quotes-tab" tabIndex={0}>
            <div className="row g-3 p-3 bg-body-tertiary border rounded mb-3 align-items-end">
              <div className="col-md-5">
                <label htmlFor="shop-sel" className="form-label small fw-semibold mb-1">Quick Quote: Retail Shop</label>
                <select id="shop-sel" className="form-select" value={accountCode} onChange={(e) => setAccountCode(e.target.value)}>
                  <option value="RET-MT-01">Sliema Pro Sports (Healthy)</option>
                  <option value="RET-IT-02">Catania Padel Club (Overdue Bill)</option>
                  <option value="RET-MT-03">Gozo Trail &amp; Swim (Healthy)</option>
                </select>
              </div>
              <div className="col-md-4">
                <label htmlFor="disc-sel" className="form-label small fw-semibold mb-1">Bulk Discount</label>
                <select id="disc-sel" className="form-select" value={volDisc} onChange={(e) => setVolDisc(e.target.value)}>
                  <option value="0.06">6% Standard</option>
                  <option value="0.10">10% Partner</option>
                  <option value="0.22">22% Deep Discount</option>
                </select>
              </div>
              <div className="col-md-3 text-md-end">
                <button type="button" className="btn btn-outline-secondary w-100" disabled={loading} onClick={submitQuote}>
                  Save Quote
                </button>
              </div>
            </div>

            <DataGridToolbar
              searchId="quote-search"
              searchLabel="Search quotes"
              searchValue={quoteSearch}
              onSearchChange={setQuoteSearch}
              searchPlaceholder="Try QT-2026 or RET-MT"
              filters={[
                {
                  id: "quote-status-filter",
                  label: "Status",
                  value: quoteStatus,
                  onChange: setQuoteStatus,
                  options: [
                    { value: "ALL", label: "All quotes" },
                    { value: "PENDING", label: "Needs OK" },
                    { value: "APPROVED", label: "Approved" },
                  ],
                },
              ]}
              totalShowing={filteredQuotes.length}
              totalAll={quotes.length}
              onExportCsv={() =>
                exportRowsToCsv(
                  "sportstrade-quotes.csv",
                  ["ID", "Account", "SKU", "Qty", "Price EUR", "Margin %", "Status"],
                  filteredQuotes.map((q) => [q.id, q.accountCode, q.sku, q.quantity, q.pocketPriceEur, q.pocketMarginPct, q.status]),
                )
              }
            />

            <div className="table-responsive border rounded">
              <table className="table table-hover align-middle mb-0">
                <caption className="visually-hidden">Recent quotes and profit status</caption>
                <thead>
                  <tr>
                    <th scope="col">Quote</th>
                    <th scope="col">Shop / SKU</th>
                    <th scope="col" className="text-end">Qty</th>
                    <th scope="col" className="text-end">Unit Price</th>
                    <th scope="col" className="text-end">Profit %</th>
                    <th scope="col">Status</th>
                    <th scope="col" className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredQuotes.map((q) => (
                    <tr key={q.id}>
                      <td className="num fw-semibold">{q.id}</td>
                      <td>
                        <div>{q.accountCode}</div>
                        <div className="small text-body-secondary num">{q.sku}</div>
                      </td>
                      <td className="num text-end">{q.quantity}</td>
                      <td className="num text-end">EUR {q.pocketPriceEur}</td>
                      <td className="num text-end">{isRetailer ? "Restricted" : `${q.pocketMarginPct}%`}</td>
                      <td>
                        <span className={`st-status ${q.status === "PENDING_APPROVAL" ? "st-tone-amber" : "st-tone-teal"}`}>
                          {q.status === "PENDING_APPROVAL" ? "Needs OK" : "Approved"}
                        </span>
                      </td>
                      <td className="text-end">
                        <div className="d-inline-flex gap-2">
                          {q.status === "PENDING_APPROVAL" && canApproveOverride && (
                            <button type="button" className="btn btn-outline-secondary btn-sm-table" disabled={loading} onClick={() => approveQuote(q.id)}>
                              Approve
                            </button>
                          )}
                          {canApproveOverride && (
                            <>
                              <button
                                type="button"
                                className="btn btn-outline-secondary btn-sm-table"
                                onClick={() => {
                                  setEditQuote({ id: q.id, quantity: q.quantity, pocketPriceEur: q.pocketPriceEur, pocketMarginPct: q.pocketMarginPct });
                                  setEditOpen(true);
                                }}
                              >
                                Edit
                              </button>
                              <button type="button" className="btn btn-outline-secondary btn-sm-table" disabled={loading} onClick={() => deleteQuoteRow(q.id)}>
                                Delete
                              </button>
                            </>
                          )}
                          {!canApproveOverride && (
                            <span className="small text-body-secondary">{canQuote ? "View only" : "Locked"}</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="tab-pane fade" id="shops-pane" role="tabpanel" aria-labelledby="shops-tab" tabIndex={0}>
            <DataGridToolbar
              searchId="shop-search"
              searchLabel="Search partner shop"
              searchValue={shopSearch}
              onSearchChange={setShopSearch}
              searchPlaceholder="Try Sliema or Catania"
              totalShowing={filteredShops.length}
              totalAll={retailers.length}
            />
            <div className="table-responsive border rounded">
              <table className="table table-hover align-middle mb-0">
                <caption className="visually-hidden">Credit limits and overdue bills</caption>
                <thead>
                  <tr>
                    <th scope="col">Shop Name</th>
                    <th scope="col" className="text-end">Old Bills (60+d)</th>
                    <th scope="col" className="text-end">Used / Limit</th>
                    <th scope="col" style={{ minWidth: "160px" }}>Utilization</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredShops.map((r) => (
                    <tr key={r.accountCode}>
                      <td className="fw-medium">{r.name}</td>
                      <td className="num text-end">EUR {r.exposure.overdue60dPlusEur}</td>
                      <td className="num text-end">EUR {r.exposure.totalExposureEur} / {r.exposure.creditLimitEur}</td>
                      <td>
                        <div className="progress" style={{ height: "10px" }} aria-label={`Credit utilization ${r.exposure.utilizationPct}%`}>
                          <div
                            className="progress-bar"
                            style={{
                              width: `${Math.min(100, r.exposure.utilizationPct)}%`,
                              backgroundColor: r.exposure.onHold || r.exposure.utilizationPct >= 75 ? "#b45309" : "#0f766e",
                            }}
                          />
                        </div>
                      </td>
                      <td>
                        <span className={`st-status ${r.exposure.onHold ? "st-tone-amber" : "st-tone-teal"}`}>
                          {r.exposure.onHold ? "Paused (Overdue)" : "Good to Order"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      <CrudModal open={editOpen} title={`Edit Quote ${editQuote.id}`} onClose={() => setEditOpen(false)}>
        <form onSubmit={saveEditQuote}>
          <div className="row g-3">
            <div className="col-md-4">
              <label htmlFor="eq-qty" className="form-label small fw-semibold">Quantity</label>
              <input id="eq-qty" type="number" className="form-control" min={1} value={editQuote.quantity} onChange={(e) => setEditQuote({ ...editQuote, quantity: Number(e.target.value) })} />
            </div>
            <div className="col-md-4">
              <label htmlFor="eq-price" className="form-label small fw-semibold">Unit Price (EUR)</label>
              <input id="eq-price" className="form-control" value={editQuote.pocketPriceEur} onChange={(e) => setEditQuote({ ...editQuote, pocketPriceEur: e.target.value })} />
            </div>
            <div className="col-md-4">
              <label htmlFor="eq-margin" className="form-label small fw-semibold">Margin %</label>
              <input id="eq-margin" type="number" step="0.1" className="form-control" value={editQuote.pocketMarginPct} onChange={(e) => setEditQuote({ ...editQuote, pocketMarginPct: Number(e.target.value) })} />
            </div>
          </div>
          <div className="d-flex justify-content-end gap-2 mt-4">
            <button type="button" className="btn btn-outline-secondary" onClick={() => setEditOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={loading}>Save Changes</button>
          </div>
        </form>
      </CrudModal>
    </ErpShell>
  );
}
