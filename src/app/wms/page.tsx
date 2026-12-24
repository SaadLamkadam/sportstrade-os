"use client";

import { useState } from "react";
import { ArrowRightLeft, MapPin, Plus, Route, Truck } from "lucide-react";
import { ErpShell } from "@/components/ErpShell";
import { useTrade } from "@/components/TradeProvider";
import { CrudModal, DataGridToolbar, exportRowsToCsv } from "@/components/CrudTableControls";
import { canRole } from "@/lib/auth/rbac";

export default function WmsPage() {
  const { snap, role, loading, callApi } = useTrade();
  const canWave = canRole(role, "wms:wave");
  const canPickPack = canRole(role, "wms:pick-pack");
  const canGradeReturns = canRole(role, "returns:grade");
  const [note, setNote] = useState<string | null>(null);
  const [pickSearch, setPickSearch] = useState("");
  const [zoneFilter, setZoneFilter] = useState("ALL");
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ orderId: "ORD-B2B-904", sku: "RUN-CARB-01", size: "EU 42", color: "Harbor Teal", qty: 4, warehouseBin: "HF-A01-02", zone: "A" as "A" | "B" | "C", aisle: 1, bay: 2 });

  const picks = snap?.wavePreview.orderedPicks ?? [];
  const filteredPicks = picks.filter((p) => {
    const q = pickSearch.trim().toLowerCase();
    const matchQ = !q || `${p.orderId} ${p.sku} ${p.warehouseBin} ${p.size}`.toLowerCase().includes(q);
    const matchZ = zoneFilter === "ALL" || p.zone === zoneFilter;
    return matchQ && matchZ;
  });

  const releaseWave = async () => {
    await callApi("Complete pick list", "/api/v1/wms/waves", {
      method: "POST",
      body: { waveId: "WAVE-HF-2026-12A" },
    });
    setNote("Pick list sent to warehouse floor. Fastest route saves 42% walking distance.");
  };

  const gradeReturn = async (grade: "GRADE_A_RESTOCK" | "GRADE_B_REFURBISH" | "GRADE_C_DEFECT_CLAIM", label: string) => {
    const res = await callApi(label, "/api/v1/returns/grade", {
      method: "POST",
      body: { rmaNumber: `RMA-${Date.now().toString().slice(-4)}`, grade, quantity: 2 },
    });
    const d = res.decision as { summary?: string } | undefined;
    setNote(d?.summary ?? `Return graded: ${label}.`);
  };

  const savePick = async (e: React.FormEvent) => {
    e.preventDefault();
    await callApi("Save pick line", "/api/v1/records", {
      method: "POST",
      body: { entity: "picks", data: { ...form, qty: Number(form.qty), aisle: Number(form.aisle), bay: Number(form.bay) } },
    });
    setNote(`Saved pick line ${form.orderId} (${form.sku}).`);
    setModalOpen(false);
  };

  const deletePick = async (orderId: string, sku: string) => {
    await callApi("Delete pick line", "/api/v1/records", {
      method: "DELETE",
      body: { entity: "picks", data: { orderId, sku } },
    });
    setNote(`Removed pick line ${orderId} (${sku}).`);
  };

  const misSlottedCount = (snap?.slotting ?? []).filter((s) => s.misSlotted).length;

  return (
    <ErpShell breadcrumb="Picking & Returns">
      <section className="card shadow-sm mb-3 st-band-compact" aria-label="Warehouse header">
        <div className="row g-3 align-items-center">
          <div className="col-lg-7">
            <h1 className="mb-1">Warehouse Picking &amp; Returns</h1>
            <p className="text-body-secondary mb-0">
              Manage Hal Far pick waves in shortest walking order and grade customer returns fast.
            </p>
          </div>
          <div className="col-lg-5 d-flex flex-wrap gap-2 justify-content-lg-end">
            {canWave && (
              <button type="button" className="btn btn-primary" disabled={loading} onClick={releaseWave}>
                Send Pick List to Staff
              </button>
            )}
            {canPickPack ? (
              <button
                type="button"
                className="btn btn-outline-secondary"
                disabled={loading}
                onClick={() => {
                  setForm({ orderId: `ORD-B2B-${Date.now().toString().slice(-3)}`, sku: "RUN-CARB-01", size: "EU 42", color: "Harbor Teal", qty: 4, warehouseBin: "HF-A01-02", zone: "A", aisle: 1, bay: 2 });
                  setModalOpen(true);
                }}
              >
                <Plus size={16} aria-hidden="true" />
                <span>Add Pick Line</span>
              </button>
            ) : (
              <span className="st-status st-tone-neutral align-self-center">
                Read-Only Warehouse View ({role} role)
              </span>
            )}
          </div>
        </div>
      </section>

      {note && (
        <div className="alert alert-success mb-3" role="status">
          {note}
        </div>
      )}

      <section className="row g-3 mb-3" aria-label="Warehouse summary">
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Wave Lines</div>
              <div className="fs-3 fw-bold num">{picks.length}</div>
              <div className="small text-body-secondary">Active picks</div>
            </div>
            <span className="st-kpi-icon st-tone-cobalt" aria-hidden="true"><Truck size={20} /></span>
          </div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Optimized Walk</div>
              <div className="fs-3 fw-bold num">{snap?.wavePreview.estimatedTravelMetersSerpentine ?? 52}m</div>
              <div className="small text-body-secondary">Down from 90m</div>
            </div>
            <span className="st-kpi-icon st-tone-teal" aria-hidden="true"><Route size={20} /></span>
          </div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Walking Saved</div>
              <div className="fs-3 fw-bold num">{snap?.wavePreview.travelReductionPct ?? 42.2}%</div>
              <div className="small text-body-secondary">Serpentine path</div>
            </div>
            <span className="st-kpi-icon st-tone-teal" aria-hidden="true"><MapPin size={20} /></span>
          </div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Shelf Moves</div>
              <div className="fs-3 fw-bold num">{misSlottedCount}</div>
              <div className="small text-body-secondary">Suggested swaps</div>
            </div>
            <span className="st-kpi-icon st-tone-amber" aria-hidden="true"><ArrowRightLeft size={20} /></span>
          </div>
        </div>
      </section>

      <section className="card shadow-sm" aria-label="Warehouse workspace">
        <div className="card-header bg-body-tertiary pt-2 pb-0 px-3">
          <ul className="nav nav-tabs card-header-tabs" role="tablist">
            <li className="nav-item" role="presentation">
              <button className="nav-link active" id="wave-tab" data-bs-toggle="tab" data-bs-target="#wave-pane" type="button" role="tab" aria-controls="wave-pane" aria-selected="true">
                Pick Wave Queue
              </button>
            </li>
            <li className="nav-item" role="presentation">
              <button className="nav-link" id="rma-tab" data-bs-toggle="tab" data-bs-target="#rma-pane" type="button" role="tab" aria-controls="rma-pane" aria-selected="false">
                Returns &amp; Shelf Slotting
              </button>
            </li>
          </ul>
        </div>

        <div className="card-body st-band-workspace tab-content">
          <div className="tab-pane fade show active" id="wave-pane" role="tabpanel" aria-labelledby="wave-tab" tabIndex={0}>
            <DataGridToolbar
              searchId="pick-search"
              searchLabel="Search order or shelf bin"
              searchValue={pickSearch}
              onSearchChange={setPickSearch}
              searchPlaceholder="Try HF-A01 or PAD"
              filters={[
                {
                  id: "pick-zone-filter",
                  label: "Zone",
                  value: zoneFilter,
                  onChange: setZoneFilter,
                  options: [
                    { value: "ALL", label: "All zones" },
                    { value: "A", label: "Zone A" },
                    { value: "B", label: "Zone B" },
                    { value: "C", label: "Zone C" },
                  ],
                },
              ]}
              totalShowing={filteredPicks.length}
              totalAll={picks.length}
              onExportCsv={() =>
                exportRowsToCsv(
                  "sportstrade-pick-wave.csv",
                  ["Order", "Shelf Bin", "Zone", "SKU", "Size", "Qty"],
                  filteredPicks.map((p) => [p.orderId, p.warehouseBin, p.zone, p.sku, p.size, p.qty]),
                )
              }
            />
            <div className="table-responsive border rounded">
              <table className="table table-hover align-middle mb-0">
                <caption className="visually-hidden">Ordered warehouse picks</caption>
                <thead>
                  <tr>
                    <th scope="col" className="text-end">Step</th>
                    <th scope="col">Order</th>
                    <th scope="col">Shelf Bin</th>
                    <th scope="col">Product</th>
                    <th scope="col" className="text-end">Qty</th>
                    <th scope="col" className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPicks.map((p, idx) => (
                    <tr key={`${p.orderId}-${p.sku}`}>
                      <td className="num text-end fw-semibold">{idx + 1}</td>
                      <td className="num">{p.orderId}</td>
                      <td className="num">{p.warehouseBin} ({p.zone})</td>
                      <td>{p.sku} ({p.size})</td>
                      <td className="num text-end fw-semibold">{p.qty}</td>
                      <td className="text-end">
                        {canPickPack ? (
                          <div className="d-inline-flex gap-2">
                            <button
                              type="button"
                              className="btn btn-outline-secondary btn-sm-table"
                              onClick={() => {
                                setForm({ orderId: p.orderId, sku: p.sku, size: p.size, color: p.color, qty: p.qty, warehouseBin: p.warehouseBin, zone: (p.zone === "B" || p.zone === "C" ? p.zone : "A"), aisle: p.aisle, bay: p.bay });
                                setModalOpen(true);
                              }}
                            >
                              Edit
                            </button>
                            <button type="button" className="btn btn-outline-secondary btn-sm-table" disabled={loading} onClick={() => deletePick(p.orderId, p.sku)}>
                              Delete
                            </button>
                          </div>
                        ) : (
                          <span className="small text-body-secondary">View only</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="tab-pane fade" id="rma-pane" role="tabpanel" aria-labelledby="rma-tab" tabIndex={0}>
            <div className="row g-4">
              <div className="col-lg-5">
                <h2 className="mb-1">Grade a Customer Return</h2>
                <p className="small text-body-secondary mb-3">
                  Pick the condition of returned items. Stock updates right away.
                </p>
                {canGradeReturns ? (
                  <div className="d-grid gap-2">
                    <button type="button" className="btn btn-outline-secondary justify-content-start" disabled={loading} onClick={() => gradeReturn("GRADE_A_RESTOCK", "Like New Return")}>
                      Like New: Put Back on Shelf
                    </button>
                    <button type="button" className="btn btn-outline-secondary justify-content-start" disabled={loading} onClick={() => gradeReturn("GRADE_B_REFURBISH", "Open Box Return")}>
                      Open Box: Clean &amp; Sell in Outlet (-25%)
                    </button>
                    <button type="button" className="btn btn-outline-secondary justify-content-start" disabled={loading} onClick={() => gradeReturn("GRADE_C_DEFECT_CLAIM", "Factory Fault Return")}>
                      Factory Fault: Claim Supplier Refund
                    </button>
                  </div>
                ) : (
                  <div className="alert alert-secondary small mb-0" role="note">
                    Return grading requires Warehouse Staff or Manager role.
                  </div>
                )}
              </div>
              <div className="col-lg-7">
                <h2 className="mb-1">Shelf Placement Tips</h2>
                <p className="small text-body-secondary mb-3">Keep fast-selling gear near the packing table.</p>
                <div className="table-responsive border rounded">
                  <table className="table table-hover align-middle mb-0">
                    <caption className="visually-hidden">Suggested shelf moves</caption>
                    <thead>
                      <tr>
                        <th scope="col">Item</th>
                        <th scope="col" className="text-end">Picks / Mo</th>
                        <th scope="col">Zone</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(snap?.slotting ?? []).map((s) => (
                        <tr key={`${s.sku}-${s.size}`}>
                          <td>{s.sku} ({s.size})</td>
                          <td className="num text-end">{s.monthlyPicks}</td>
                          <td>
                            <span className={`st-status ${s.misSlotted ? "st-tone-amber" : "st-tone-teal"}`}>
                              {s.misSlotted ? `Move to ${s.recommendedZone}` : `Zone ${s.currentZone} OK`}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <CrudModal open={modalOpen} title={`Save Pick Line ${form.orderId}`} onClose={() => setModalOpen(false)}>
        <form onSubmit={savePick}>
          <div className="row g-3">
            <div className="col-md-6">
              <label htmlFor="pk-order" className="form-label small fw-semibold">Order ID</label>
              <input id="pk-order" className="form-control" required value={form.orderId} onChange={(e) => setForm({ ...form, orderId: e.target.value })} />
            </div>
            <div className="col-md-6">
              <label htmlFor="pk-sku" className="form-label small fw-semibold">SKU Code</label>
              <input id="pk-sku" className="form-control" required value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} />
            </div>
            <div className="col-md-4">
              <label htmlFor="pk-bin" className="form-label small fw-semibold">Shelf Bin</label>
              <input id="pk-bin" className="form-control" required value={form.warehouseBin} onChange={(e) => setForm({ ...form, warehouseBin: e.target.value })} />
            </div>
            <div className="col-md-4">
              <label htmlFor="pk-zone" className="form-label small fw-semibold">Zone</label>
              <select id="pk-zone" className="form-select" value={form.zone} onChange={(e) => setForm({ ...form, zone: e.target.value as "A" | "B" | "C" })}>
                <option value="A">Zone A</option>
                <option value="B">Zone B</option>
                <option value="C">Zone C</option>
              </select>
            </div>
            <div className="col-md-4">
              <label htmlFor="pk-qty" className="form-label small fw-semibold">Qty</label>
              <input id="pk-qty" type="number" min={1} className="form-control" value={form.qty} onChange={(e) => setForm({ ...form, qty: Number(e.target.value) })} />
            </div>
          </div>
          <div className="d-flex justify-content-end gap-2 mt-4">
            <button type="button" className="btn btn-outline-secondary" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={loading}>Save Pick Line</button>
          </div>
        </form>
      </CrudModal>
    </ErpShell>
  );
}
