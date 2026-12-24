"use client";

import { useState } from "react";
import { Boxes, CheckCircle2, Layers, Plus, ShieldAlert } from "lucide-react";
import { ErpShell } from "@/components/ErpShell";
import { useTrade } from "@/components/TradeProvider";
import { canRole } from "@/lib/auth/rbac";
import {
  CrudModal,
  DataGridPagination,
  DataGridToolbar,
  exportRowsToCsv,
} from "@/components/CrudTableControls";

interface ReplenishResult {
  sku: string;
  safetyStockUnits: number;
  reorderPointUnits: number;
  snappedPoQty: number;
  estimatedCbm: number;
  containerFillPct40Hc: number;
  sizeCurveBreakdown: Array<{ size: string; weightPct: number; units: number }>;
}

const DEFAULT_PLAN: ReplenishResult = {
  sku: "RUN-CARB-01",
  safetyStockUnits: 145,
  reorderPointUnits: 787,
  snappedPoQty: 984,
  estimatedCbm: 10.82,
  containerFillPct40Hc: 16.0,
  sizeCurveBreakdown: [
    { size: "EU 39", weightPct: 8, units: 79 },
    { size: "EU 40", weightPct: 13, units: 128 },
    { size: "EU 41", weightPct: 19, units: 187 },
    { size: "EU 42", weightPct: 24, units: 236 },
    { size: "EU 43", weightPct: 18, units: 177 },
    { size: "EU 44", weightPct: 12, units: 118 },
    { size: "EU 45", weightPct: 6, units: 59 },
  ],
};

interface InventoryFormState {
  mode: "create" | "edit";
  sku: string;
  title: string;
  category: string;
  size: string;
  color: string;
  warehouseBin: string;
  abcZone: "A" | "B" | "C";
  msrpExVatEur: string;
  onHand: number;
  onHandDelta: number;
}

const EMPTY_FORM: InventoryFormState = {
  mode: "create",
  sku: "",
  title: "",
  category: "Footwear",
  size: "EU 42",
  color: "Navy",
  warehouseBin: "HF-A01-09",
  abcZone: "A",
  msrpExVatEur: "129.00",
  onHand: 40,
  onHandDelta: 0,
};

export default function InventoryPage() {
  const { snap, role, loading, callApi } = useTrade();
  const canWriteInventory = canRole(role, "inventory:write");
  const canOptimize = canRole(role, "replenishment:optimize");
  const [filter, setFilter] = useState("");
  const [catFilter, setCatFilter] = useState("ALL");
  const [zoneFilter, setZoneFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);
  const [category, setCategory] = useState<"Footwear" | "Padel" | "Triathlon" | "Football">("Footwear");
  const [monthIdx, setMonthIdx] = useState(8);
  const [opt, setOpt] = useState<ReplenishResult>(DEFAULT_PLAN);
  const [note, setNote] = useState<string | null>(null);
  const [noteTone, setNoteTone] = useState<"success" | "warning" | "danger">("success");
  const [modalError, setModalError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<InventoryFormState>(EMPTY_FORM);

  const inventory = snap?.inventory ?? [];
  const q = filter.trim().toLowerCase();
  const filtered = inventory.filter((v) => {
    const matchQ = !q || `${v.sku} ${v.title} ${v.size} ${v.color} ${v.category} ${v.warehouseBin}`.toLowerCase().includes(q);
    const matchCat = catFilter === "ALL" || v.category === catFilter;
    const matchZone = zoneFilter === "ALL" || v.abcZone === zoneFilter;
    return matchQ && matchCat && matchZone;
  });

  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)));
  const pagedRows = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const totalOnHand = inventory.reduce((s, v) => s + v.onHand, 0);
  const totalReserved = inventory.reduce((s, v) => s + v.reserved, 0);
  const totalAllocated = inventory.reduce((s, v) => s + v.allocated, 0);
  const totalAvailable = inventory.reduce((s, v) => s + v.available, 0);

  const openCreate = () => {
    setModalError(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (v: (typeof inventory)[number]) => {
    setModalError(null);
    setForm({
      mode: "edit",
      sku: v.sku,
      title: v.title,
      category: v.category,
      size: v.size,
      color: v.color,
      warehouseBin: v.warehouseBin,
      abcZone: (v.abcZone === "B" || v.abcZone === "C" ? v.abcZone : "A"),
      msrpExVatEur: v.msrpExVatEur,
      onHand: v.onHand,
      onHandDelta: 0,
    });
    setModalOpen(true);
  };

  const saveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    if (form.mode === "create") {
      if (!Number.isInteger(form.onHand) || form.onHand <= 0 || form.onHand > 50000) {
        const msg = `Initial stock quantity must be a positive whole number between 1 and 50,000 (received ${form.onHand}).`;
        setModalError(msg);
        setNoteTone("danger");
        setNote(msg);
        return;
      }
    } else if (!Number.isInteger(form.onHandDelta) || Math.abs(form.onHandDelta) > 100000) {
      const msg = "Stock adjustment must be a whole integer between -100,000 and 100,000.";
      setModalError(msg);
      setNoteTone("danger");
      setNote(msg);
      return;
    }

    const method = form.mode === "create" ? "POST" : "PATCH";
    const res = await callApi(
      form.mode === "create" ? "Add product size" : "Update product size",
      "/api/v1/records",
      {
        method,
        body: {
          entity: "inventory",
          data: {
            sku: form.sku,
            title: form.title,
            category: form.category,
            size: form.size,
            color: form.color,
            warehouseBin: form.warehouseBin,
            abcZone: form.abcZone,
            msrpExVatEur: form.msrpExVatEur,
            onHand: form.mode === "create" ? Number(form.onHand) : undefined,
            onHandDelta: form.mode === "edit" ? Number(form.onHandDelta) : undefined,
          },
        },
      },
    );
    if (!res.ok) {
      const errMsg = String(res.detail ?? `Request rejected (HTTP ${res.httpStatus}).`);
      setModalError(errMsg);
      setNoteTone(res.code === "ST-1013" ? "warning" : "danger");
      setNote(errMsg);
      return;
    }
    setNoteTone("success");
    setNote(
      form.mode === "create"
        ? `Added ${form.sku.toUpperCase()} (${form.size}) to the Hal Far stock table.`
        : `Updated ${form.sku} (${form.size}) in shelf ${form.warehouseBin}.`,
    );
    setModalOpen(false);
  };

  const deleteRow = async (sku: string, size: string, color: string) => {
    const res = await callApi(`Delete ${sku} ${size}`, "/api/v1/records", {
      method: "DELETE",
      body: { entity: "inventory", data: { sku, size, color } },
    });
    if (!res.ok) {
      setNoteTone(res.code === "ST-1013" ? "warning" : "danger");
      setNote(String(res.detail ?? "Delete blocked by permissions."));
    } else {
      setNoteTone("success");
      setNote(`Removed ${sku} (${size}, ${color}) from the stock table.`);
    }
  };

  const reserveFive = async () => {
    const res = await callApi("Reserve 5 pairs EU 42", "/api/v1/inventory/events", {
      method: "POST",
      idempotencyKey: "demo-reserve-eu42-5",
      body: {
        eventType: "STOCK_RESERVED",
        sku: "RUN-CARB-01",
        size: "EU 42",
        color: "Harbor Teal",
        warehouseBin: "HF-A01-02",
        quantityDelta: 0,
        reservedDelta: 5,
        allocatedDelta: 0,
        referenceId: "ORD-DEMO-42",
      },
    });
    if (res.replayed) {
      setNote("Already reserved! Duplicate click safely ignored so stock is never double-booked.");
    } else {
      setNote("Reserved 5 pairs of EU 42 Running Shoes for Order ORD-DEMO-42.");
    }
  };

  const runOptimize = async () => {
    const res = await callApi("Update reorder plan", "/api/v1/replenishment/optimize", {
      method: "POST",
      body: { category, monthIndex0to11: monthIdx, serviceLevelZ: 1.65, currentAvailable: 140, inTransit: 80 },
    });
    if (res.result) {
      setOpt(res.result as ReplenishResult);
      setNote(`Reorder plan updated for ${category}. Rounded cleanly to full supplier boxes.`);
    }
  };

  return (
    <ErpShell breadcrumb="Stock by Size">
      <section className="card shadow-sm mb-3 st-band-compact" aria-label="Stock header">
        <div className="row g-3 align-items-center">
          <div className="col-lg-7">
            <h1 className="mb-1">Stock by Size &amp; Reorders</h1>
            <p className="text-body-secondary mb-0">
              Search, filter, add, edit, or delete shoe sizes in Hal Far warehouse. Export CSV anytime.
            </p>
          </div>
          <div className="col-lg-5 d-flex flex-wrap gap-2 justify-content-lg-end">
            {canWriteInventory ? (
              <>
                <button type="button" className="btn btn-primary" disabled={loading} onClick={openCreate}>
                  <Plus size={16} aria-hidden="true" />
                  <span>Add Product Size</span>
                </button>
                <button type="button" className="btn btn-outline-secondary" disabled={loading} onClick={reserveFive}>
                  Reserve 5 Pairs (EU 42)
                </button>
              </>
            ) : (
              <span className="st-status st-tone-neutral align-self-center">
                Read-Only Catalog View ({role} role)
              </span>
            )}
          </div>
        </div>
      </section>

      {note && (
        <div
          className={`alert ${noteTone === "danger" ? "alert-danger" : noteTone === "warning" ? "alert-warning" : "alert-success"} mb-3`}
          role="status"
        >
          {note}
        </div>
      )}

      <section className="row g-3 mb-3" aria-label="Stock summary">
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Total On Shelf</div>
              <div className="fs-3 fw-bold num">{totalOnHand}</div>
              <div className="small text-body-secondary">Hal Far warehouse</div>
            </div>
            <span className="st-kpi-icon st-tone-cobalt" aria-hidden="true"><Boxes size={20} /></span>
          </div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Reserved Stock</div>
              <div className="fs-3 fw-bold num">{totalReserved}</div>
              <div className="small text-body-secondary">Held for orders</div>
            </div>
            <span className="st-kpi-icon st-tone-amber" aria-hidden="true"><ShieldAlert size={20} /></span>
          </div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Allocated (In Pick)</div>
              <div className="fs-3 fw-bold num">{totalAllocated}</div>
              <div className="small text-body-secondary">Packed or staging.</div>
            </div>
            <span className="st-kpi-icon st-tone-amber" aria-hidden="true"><Layers size={20} /></span>
          </div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Ready to Sell</div>
              <div className="fs-3 fw-bold num">{totalAvailable}</div>
              <div className="small text-body-secondary">On Hand - Reserved - Allocated.</div>
            </div>
            <span className="st-kpi-icon st-tone-teal" aria-hidden="true"><CheckCircle2 size={20} /></span>
          </div>
        </div>
      </section>

      <section className="card shadow-sm" aria-label="Stock workspace">
        <div className="card-header bg-body-tertiary pt-2 pb-0 px-3">
          <ul className="nav nav-tabs card-header-tabs" role="tablist">
            <li className="nav-item" role="presentation">
              <button
                className="nav-link active"
                id="stock-tab"
                data-bs-toggle="tab"
                data-bs-target="#stock-pane"
                type="button"
                role="tab"
                aria-controls="stock-pane"
                aria-selected="true"
              >
                Warehouse Stock
              </button>
            </li>
            <li className="nav-item" role="presentation">
              <button
                className="nav-link"
                id="planner-tab"
                data-bs-toggle="tab"
                data-bs-target="#planner-pane"
                type="button"
                role="tab"
                aria-controls="planner-pane"
                aria-selected="false"
              >
                Smart Reorder Planner
              </button>
            </li>
          </ul>
        </div>

        <div className="card-body st-band-workspace tab-content">
          <div className="tab-pane fade show active" id="stock-pane" role="tabpanel" aria-labelledby="stock-tab" tabIndex={0}>
            <DataGridToolbar
              searchId="sku-filter"
              searchLabel="Search product, SKU, or size"
              searchValue={filter}
              onSearchChange={(val) => {
                setFilter(val);
                setPage(1);
              }}
              searchPlaceholder="Try EU 42 or Padel"
              filters={[
                {
                  id: "inv-cat-filter",
                  label: "Category",
                  value: catFilter,
                  onChange: (val) => {
                    setCatFilter(val);
                    setPage(1);
                  },
                  options: [
                    { value: "ALL", label: "All categories" },
                    { value: "Footwear", label: "Footwear" },
                    { value: "Padel", label: "Padel" },
                    { value: "Triathlon", label: "Triathlon" },
                    { value: "Football", label: "Football" },
                  ],
                },
                {
                  id: "inv-zone-filter",
                  label: "Zone",
                  value: zoneFilter,
                  onChange: (val) => {
                    setZoneFilter(val);
                    setPage(1);
                  },
                  options: [
                    { value: "ALL", label: "All zones" },
                    { value: "A", label: "Zone A (Fast)" },
                    { value: "B", label: "Zone B (Mid)" },
                    { value: "C", label: "Zone C (Slow)" },
                  ],
                },
              ]}
              totalShowing={filtered.length}
              totalAll={inventory.length}
              onExportCsv={() =>
                exportRowsToCsv(
                  "sportstrade-inventory.csv",
                  ["SKU", "Title", "Category", "Size", "Color", "Bin", "Zone", "On Hand", "Reserved", "Available", "MSRP EUR"],
                  filtered.map((v) => [
                    v.sku,
                    v.title,
                    v.category,
                    v.size,
                    v.color,
                    v.warehouseBin,
                    v.abcZone,
                    v.onHand,
                    v.reserved,
                    v.available,
                    v.msrpExVatEur,
                  ]),
                )
              }
            />

            <div className="table-responsive border rounded">
              <table className="table table-hover align-middle mb-0">
                <caption className="visually-hidden">Available stock by size and color</caption>
                <thead>
                  <tr>
                    <th scope="col">SKU</th>
                    <th scope="col">Product</th>
                    <th scope="col">Size / Color</th>
                    <th scope="col">Shelf</th>
                    <th scope="col" className="text-end">On Hand</th>
                    <th scope="col" className="text-end">Reserved</th>
                    <th scope="col" className="text-end">Allocated</th>
                    <th scope="col" className="text-end">Available</th>
                    {canWriteInventory && <th scope="col" className="text-end">Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {pagedRows.map((v) => (
                    <tr key={`${v.sku}-${v.size}-${v.color}`}>
                      <td className="num fw-semibold">{v.sku}</td>
                      <td>
                        <div className="fw-medium">{v.title}</div>
                        <div className="small text-body-secondary">{v.category}</div>
                      </td>
                      <td>{v.size} / {v.color}</td>
                      <td className="num">{v.warehouseBin} ({v.abcZone})</td>
                      <td className="num text-end">{v.onHand}</td>
                      <td className="num text-end">{v.reserved}</td>
                      <td className="num text-end">{v.allocated}</td>
                      <td className="text-end">
                        <span className={`st-status ${v.available > 60 ? "st-tone-teal" : "st-tone-amber"}`}>
                          {v.available} left
                        </span>
                      </td>
                      {canWriteInventory && (
                        <td className="text-end">
                          <div className="d-inline-flex gap-2">
                            <button
                              type="button"
                              className="btn btn-outline-secondary btn-sm-table"
                              onClick={() => openEdit(v)}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline-secondary btn-sm-table"
                              disabled={loading}
                              onClick={() => deleteRow(v.sku, v.size, v.color)}
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                  {pagedRows.length === 0 && (
                    <tr>
                      <td colSpan={canWriteInventory ? 9 : 8} className="text-center text-body-secondary py-4">
                        No products match your search or filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <DataGridPagination
              idPrefix="inv-page"
              page={safePage}
              pageSize={pageSize}
              total={filtered.length}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
            />
          </div>

          <div className="tab-pane fade" id="planner-pane" role="tabpanel" aria-labelledby="planner-tab" tabIndex={0}>
            <div className="row g-4">
              <div className="col-lg-4">
                <h2 className="mb-1">Smart Reorder Planner</h2>
                <p className="small text-body-secondary mb-3">
                  Recommended order: <strong className="num">{opt.snappedPoQty} items</strong> ({opt.containerFillPct40Hc}% of a 40ft container).
                </p>
                <div className="mb-3">
                  <label htmlFor="cat-sel" className="form-label small fw-semibold">Sport Category</label>
                  <select id="cat-sel" className="form-select" value={category} onChange={(e) => setCategory(e.target.value as typeof category)}>
                    <option value="Footwear">Running Shoes</option>
                    <option value="Padel">Padel Rackets</option>
                    <option value="Triathlon">Triathlon Wetsuits</option>
                    <option value="Football">Match Footballs</option>
                  </select>
                </div>
                <div className="mb-3">
                  <label htmlFor="month-sel" className="form-label small fw-semibold">Season</label>
                  <select id="month-sel" className="form-select" value={monthIdx} onChange={(e) => setMonthIdx(Number(e.target.value))}>
                    <option value={4}>May (Summer Peak)</option>
                    <option value={8}>September (Club Season)</option>
                    <option value={11}>December</option>
                  </select>
                </div>
                <button type="button" className="btn btn-outline-secondary" disabled={loading || !canOptimize} onClick={runOptimize}>
                  {canOptimize ? "Update Reorder Plan" : "Reorder View Only"}
                </button>
              </div>
              <div className="col-lg-8">
                <div className="table-responsive border rounded">
                  <table className="table table-hover align-middle mb-0">
                    <caption className="visually-hidden">Recommended units to order per shoe size</caption>
                    <thead>
                      <tr>
                        <th scope="col">Shoe Size</th>
                        <th scope="col" className="text-end">Share of Sales</th>
                        <th scope="col" className="text-end">Units to Order</th>
                      </tr>
                    </thead>
                    <tbody>
                      {opt.sizeCurveBreakdown.map((b) => (
                        <tr key={b.size}>
                          <td className="num fw-medium">{b.size}</td>
                          <td className="num text-end">{b.weightPct}%</td>
                          <td className="num text-end fw-semibold">{b.units}</td>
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

      <CrudModal
        open={modalOpen}
        title={form.mode === "create" ? "Add Product Size" : `Edit ${form.sku} (${form.size})`}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={saveForm}>
          {modalError && (
            <div className="alert alert-danger py-2 small mb-3" role="alert">
              {modalError}
            </div>
          )}
          <div className="row g-3">
            <div className="col-md-4">
              <label htmlFor="inv-sku" className="form-label small fw-semibold">SKU Code</label>
              <input
                id="inv-sku"
                className="form-control"
                required
                disabled={form.mode === "edit"}
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value })}
                placeholder="RUN-TRAIL-02"
              />
            </div>
            <div className="col-md-8">
              <label htmlFor="inv-title" className="form-label small fw-semibold">Product Name</label>
              <input
                id="inv-title"
                className="form-control"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Harbor Trail Runner"
              />
            </div>
            <div className="col-md-4">
              <label htmlFor="inv-cat" className="form-label small fw-semibold">Category</label>
              <select
                id="inv-cat"
                className="form-select"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                <option value="Footwear">Footwear</option>
                <option value="Padel">Padel</option>
                <option value="Triathlon">Triathlon</option>
                <option value="Football">Football</option>
              </select>
            </div>
            <div className="col-md-4">
              <label htmlFor="inv-size" className="form-label small fw-semibold">Size</label>
              <input
                id="inv-size"
                className="form-control"
                required
                disabled={form.mode === "edit"}
                value={form.size}
                onChange={(e) => setForm({ ...form, size: e.target.value })}
              />
            </div>
            <div className="col-md-4">
              <label htmlFor="inv-color" className="form-label small fw-semibold">Color</label>
              <input
                id="inv-color"
                className="form-control"
                required
                disabled={form.mode === "edit"}
                value={form.color}
                onChange={(e) => setForm({ ...form, color: e.target.value })}
              />
            </div>
            <div className="col-md-4">
              <label htmlFor="inv-bin" className="form-label small fw-semibold">Shelf Bin</label>
              <input
                id="inv-bin"
                className="form-control"
                required
                value={form.warehouseBin}
                onChange={(e) => setForm({ ...form, warehouseBin: e.target.value })}
              />
            </div>
            <div className="col-md-4">
              <label htmlFor="inv-zone" className="form-label small fw-semibold">ABC Zone</label>
              <select
                id="inv-zone"
                className="form-select"
                value={form.abcZone}
                onChange={(e) => setForm({ ...form, abcZone: e.target.value as "A" | "B" | "C" })}
              >
                <option value="A">Zone A (Fast)</option>
                <option value="B">Zone B (Medium)</option>
                <option value="C">Zone C (Slow)</option>
              </select>
            </div>
            <div className="col-md-4">
              <label htmlFor="inv-qty" className="form-label small fw-semibold">
                {form.mode === "create" ? "Initial Stock Qty" : "Stock Adjustment (+/-)"}
              </label>
              <input
                id="inv-qty"
                type="number"
                required
                step={1}
                min={form.mode === "create" ? 1 : -100000}
                max={form.mode === "create" ? 50000 : 100000}
                className="form-control"
                value={form.mode === "create" ? form.onHand : form.onHandDelta}
                onChange={(e) =>
                  form.mode === "create"
                    ? setForm({ ...form, onHand: Number(e.target.value) })
                    : setForm({ ...form, onHandDelta: Number(e.target.value) })
                }
              />
            </div>
          </div>
          <div className="d-flex justify-content-end gap-2 mt-4">
            <button type="button" className="btn btn-outline-secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {form.mode === "create" ? "Save Product" : "Save Changes"}
            </button>
          </div>
        </form>
      </CrudModal>
    </ErpShell>
  );
}
