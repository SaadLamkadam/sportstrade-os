"use client";

import { useState } from "react";
import { Boxes, CheckCircle2, Layers, Plus, ShieldAlert } from "lucide-react";
import { ErpShell } from "@/components/ErpShell";
import { useTrade } from "@/components/TradeProvider";
import { CrudModal } from "@/components/CrudTableControls";
import { EnterpriseDataTable, formatEur, type DataTableColumn } from "@/components/EnterpriseDataTable";
import { GovErrorSummary, PageHeaderCard, ValidatedField, type FieldValidationError } from "@/components/FormControls";
import { canRole } from "@/lib/auth/rbac";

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

  const [category, setCategory] = useState<"Footwear" | "Padel" | "Triathlon" | "Football">("Footwear");
  const [monthIdx, setMonthIdx] = useState(8);
  const [opt, setOpt] = useState<ReplenishResult>(DEFAULT_PLAN);
  const [note, setNote] = useState<string | null>(null);
  const [noteTone, setNoteTone] = useState<"success" | "warning" | "danger">("success");
  const [formErrors, setFormErrors] = useState<FieldValidationError[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<InventoryFormState>(EMPTY_FORM);

  const inventory = snap?.inventory ?? [];
  const totalOnHand = inventory.reduce((s, v) => s + v.onHand, 0);
  const totalReserved = inventory.reduce((s, v) => s + v.reserved, 0);
  const totalAllocated = inventory.reduce((s, v) => s + v.allocated, 0);
  const totalAvailable = inventory.reduce((s, v) => s + v.available, 0);

  const errorFor = (fieldId: string) => formErrors.find((e) => e.fieldId === fieldId) ?? null;

  const openCreate = () => {
    setFormErrors([]);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (v: (typeof inventory)[number]) => {
    setFormErrors([]);
    setForm({
      mode: "edit",
      sku: v.sku,
      title: v.title,
      category: v.category,
      size: v.size,
      color: v.color,
      warehouseBin: v.warehouseBin,
      abcZone: v.abcZone === "B" || v.abcZone === "C" ? v.abcZone : "A",
      msrpExVatEur: v.msrpExVatEur,
      onHand: v.onHand,
      onHandDelta: 0,
    });
    setModalOpen(true);
  };

  const validateClientForm = (): FieldValidationError[] => {
    const errs: FieldValidationError[] = [];
    const skuNorm = form.sku.trim().toUpperCase();
    if (skuNorm.length < 3 || !/^[A-Z0-9-]+$/.test(skuNorm)) {
      errs.push({
        fieldId: "inv-sku",
        label: "SKU code",
        what: "SKU format is invalid.",
        why: "SKUs must be at least 3 characters using uppercase letters, digits, or hyphens.",
        fix: "Enter a code like RUN-TRAIL-02.",
      });
    }
    if (form.title.trim().length < 2) {
      errs.push({
        fieldId: "inv-title",
        label: "Product name",
        what: "Product name is required.",
        why: "Operators need a readable title on pick lists and invoices.",
        fix: "Enter at least 2 characters.",
      });
    }
    if (form.mode === "create") {
      const dup = inventory.find(
        (v) =>
          v.sku.toUpperCase() === skuNorm &&
          v.size.toUpperCase() === form.size.trim().toUpperCase() &&
          v.color.toLowerCase() === form.color.trim().toLowerCase(),
      );
      if (dup) {
        errs.push({
          fieldId: "inv-sku",
          label: "SKU / size / color",
          what: `Duplicate variant ${dup.sku} (${dup.size} / ${dup.color}).`,
          why: "Each SKU-size-color combination maps to one unique ledger row.",
          fix: "Use Edit on the existing row to adjust stock, or enter a new size/color.",
        });
      }
      if (!Number.isInteger(form.onHand) || form.onHand <= 0 || form.onHand > 50000) {
        errs.push({
          fieldId: "inv-qty",
          label: "Initial stock quantity",
          what: `Received invalid quantity (${form.onHand}).`,
          why: "Initial stock must be a positive whole integer between 1 and 50,000.",
          fix: "Enter a whole number greater than zero (e.g. 40).",
        });
      }
    } else if (!Number.isInteger(form.onHandDelta) || Math.abs(form.onHandDelta) > 100000) {
      errs.push({
        fieldId: "inv-qty",
        label: "Stock adjustment",
        what: `Received invalid adjustment (${form.onHandDelta}).`,
        why: "Adjustments must be whole integers between -100,000 and 100,000.",
        fix: "Enter a whole number delta (e.g. +10 or -5).",
      });
    }
    const msrpNum = Number(form.msrpExVatEur);
    if (!Number.isFinite(msrpNum) || msrpNum <= 0) {
      errs.push({
        fieldId: "inv-msrp",
        label: "Unit MSRP (EUR)",
        what: "Price must be greater than zero.",
        why: "Storefronts and margin guardrails divide by unit MSRP.",
        fix: "Enter a positive decimal amount like 129.00.",
      });
    }
    return errs;
  };

  const saveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validateClientForm();
    if (errs.length > 0) {
      setFormErrors(errs);
      setNoteTone("danger");
      setNote(errs[0].what);
      return;
    }
    setFormErrors([]);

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
      setFormErrors([
        {
          fieldId: res.code === "ST-4008" ? "inv-sku" : "inv-qty",
          label: "Server validation",
          what: errMsg,
          why: `Server returned HTTP ${res.httpStatus} (${String(res.code ?? "ERROR")}).`,
          fix: "Review your inputs and try again.",
        },
      ]);
      setNoteTone(res.code === "ST-1013" ? "warning" : "danger");
      setNote(errMsg);
      return;
    }
    setNoteTone("success");
    setNote(
      form.mode === "create"
        ? `Added ${form.sku.toUpperCase()} (${form.size}) to Hal Far stock.`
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
      setNote(`Removed ${sku} (${size}, ${color}) from stock.`);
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
    if (!res.ok) {
      setNoteTone("danger");
      setNote(String(res.detail ?? "Reservation failed."));
      return;
    }
    setNoteTone("success");
    setNote(
      res.replayed
        ? "Already reserved. Duplicate click safely ignored via idempotency key."
        : "Reserved 5 pairs of EU 42 Running Shoes for ORD-DEMO-42.",
    );
  };

  const runOptimize = async () => {
    const res = await callApi("Update reorder plan", "/api/v1/replenishment/optimize", {
      method: "POST",
      body: { category, monthIndex0to11: monthIdx, serviceLevelZ: 1.65, currentAvailable: 140, inTransit: 80 },
    });
    if (res.result) {
      setOpt(res.result as ReplenishResult);
      setNoteTone("success");
      setNote(`Reorder plan updated for ${category}. Rounded cleanly to supplier MOQ.`);
    }
  };

  type InvRow = (typeof inventory)[number];
  const columns: DataTableColumn<InvRow>[] = [
    {
      id: "sku",
      header: "SKU",
      sortable: true,
      sortValue: (v) => v.sku,
      exportValue: (v) => v.sku,
      cell: (v) => <span className="num fw-semibold">{v.sku}</span>,
    },
    {
      id: "product",
      header: "Product",
      sortable: true,
      sortValue: (v) => v.title,
      exportValue: (v) => v.title,
      cell: (v) => (
        <div>
          <div className="fw-medium">{v.title}</div>
          <div className="small text-body-secondary">{v.category}</div>
        </div>
      ),
    },
    {
      id: "variant",
      header: "Size / color",
      sortable: true,
      sortValue: (v) => `${v.size} ${v.color}`,
      exportValue: (v) => `${v.size} / ${v.color}`,
      cell: (v) => `${v.size} / ${v.color}`,
    },
    {
      id: "bin",
      header: "Shelf bin",
      sortable: true,
      sortValue: (v) => v.warehouseBin,
      exportValue: (v) => `${v.warehouseBin} (${v.abcZone})`,
      cell: (v) => <span className="num">{v.warehouseBin} ({v.abcZone})</span>,
    },
    {
      id: "onHand",
      header: "On hand",
      align: "end",
      sortable: true,
      sortValue: (v) => v.onHand,
      exportValue: (v) => v.onHand,
      cell: (v) => v.onHand,
    },
    {
      id: "reserved",
      header: "Reserved",
      align: "end",
      sortable: true,
      sortValue: (v) => v.reserved,
      exportValue: (v) => v.reserved,
      cell: (v) => v.reserved,
    },
    {
      id: "allocated",
      header: "Allocated",
      align: "end",
      sortable: true,
      sortValue: (v) => v.allocated,
      exportValue: (v) => v.allocated,
      cell: (v) => v.allocated,
    },
    {
      id: "available",
      header: "Available",
      align: "end",
      sortable: true,
      sortValue: (v) => v.available,
      exportValue: (v) => v.available,
      cell: (v) => (
        <span className={`st-status ${v.available > 60 ? "st-tone-teal" : "st-tone-amber"}`}>
          {v.available} left
        </span>
      ),
    },
    {
      id: "msrp",
      header: "Unit MSRP",
      align: "end",
      sortable: true,
      sortValue: (v) => Number(v.msrpExVatEur),
      exportValue: (v) => v.msrpExVatEur,
      cell: (v) => formatEur(v.msrpExVatEur),
    },
    ...(canWriteInventory
      ? [
          {
            id: "actions",
            header: "Actions",
            align: "end" as const,
            cell: (v: InvRow) => (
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
            ),
          },
        ]
      : []),
  ];

  return (
    <ErpShell breadcrumb="Stock by Size">
      <PageHeaderCard
        title="Stock by size and reorders"
        description="Search, sort, filter, select, and export Hal Far inventory. On hand - Reserved - Allocated = Available."
        primaryAction={
          canWriteInventory ? (
            <button type="button" className="btn btn-primary" disabled={loading} onClick={openCreate}>
              <Plus size={16} aria-hidden="true" />
              <span>Add product size</span>
            </button>
          ) : undefined
        }
        secondaryActions={
          canWriteInventory ? (
            <button type="button" className="btn btn-outline-secondary" disabled={loading} onClick={reserveFive}>
              Reserve 5 pairs (EU 42)
            </button>
          ) : (
            <span className="st-status st-tone-neutral">Read-only catalog ({role} role)</span>
          )
        }
      />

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
              <div className="small text-body-secondary mb-1">Total on shelf</div>
              <div className="fs-3 fw-bold num">{totalOnHand}</div>
              <div className="small text-body-secondary">Hal Far warehouse</div>
            </div>
            <span className="st-kpi-icon st-tone-cobalt" aria-hidden="true"><Boxes size={20} /></span>
          </div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Reserved stock</div>
              <div className="fs-3 fw-bold num">{totalReserved}</div>
              <div className="small text-body-secondary">Held for orders</div>
            </div>
            <span className="st-kpi-icon st-tone-amber" aria-hidden="true"><ShieldAlert size={20} /></span>
          </div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Allocated (in pick)</div>
              <div className="fs-3 fw-bold num">{totalAllocated}</div>
              <div className="small text-body-secondary">Packed or staging</div>
            </div>
            <span className="st-kpi-icon st-tone-amber" aria-hidden="true"><Layers size={20} /></span>
          </div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Ready to sell</div>
              <div className="fs-3 fw-bold num">{totalAvailable}</div>
              <div className="small text-body-secondary">On hand - Reserved - Allocated</div>
            </div>
            <span className="st-kpi-icon st-tone-teal" aria-hidden="true"><CheckCircle2 size={20} /></span>
          </div>
        </div>
      </section>

      <section className="card shadow-sm" aria-label="Stock workspace">
        <div className="card-header bg-body-tertiary pt-2 pb-0 px-3">
          <ul className="nav nav-tabs card-header-tabs" role="tablist">
            <li className="nav-item" role="presentation">
              <button className="nav-link active" id="stock-tab" data-bs-toggle="tab" data-bs-target="#stock-pane" type="button" role="tab" aria-controls="stock-pane" aria-selected="true">
                Warehouse stock
              </button>
            </li>
            <li className="nav-item" role="presentation">
              <button className="nav-link" id="planner-tab" data-bs-toggle="tab" data-bs-target="#planner-pane" type="button" role="tab" aria-controls="planner-pane" aria-selected="false">
                Reorder planner
              </button>
            </li>
          </ul>
        </div>

        <div className="card-body st-band-workspace tab-content">
          <div className="tab-pane fade show active" id="stock-pane" role="tabpanel" aria-labelledby="stock-tab" tabIndex={0}>
            <EnterpriseDataTable
              idPrefix="inv"
              caption="Available stock by size and color"
              rows={inventory}
              getRowId={(v) => `${v.sku}::${v.size}::${v.color}`}
              columns={columns}
              searchLabel="Search product, SKU, or size"
              searchPlaceholder="Try EU 42 or Padel"
              searchText={(v) => `${v.sku} ${v.title} ${v.size} ${v.color} ${v.category} ${v.warehouseBin}`}
              exportFilename="sportstrade-inventory.csv"
              initialSortId="sku"
              initialPageSize={5}
              loading={!snap}
              filters={[
                {
                  id: "category",
                  label: "Category",
                  options: [
                    { value: "ALL", label: "All categories" },
                    { value: "Footwear", label: "Footwear" },
                    { value: "Padel", label: "Padel" },
                    { value: "Triathlon", label: "Triathlon" },
                    { value: "Football", label: "Football" },
                    { value: "Apparel", label: "Apparel" },
                  ],
                  predicate: (v, val) => v.category === val,
                },
                {
                  id: "zone",
                  label: "Zone",
                  options: [
                    { value: "ALL", label: "All zones" },
                    { value: "A", label: "Zone A (Fast)" },
                    { value: "B", label: "Zone B (Mid)" },
                    { value: "C", label: "Zone C (Slow)" },
                  ],
                  predicate: (v, val) => v.abcZone === val,
                },
              ]}
            />
          </div>

          <div className="tab-pane fade" id="planner-pane" role="tabpanel" aria-labelledby="planner-tab" tabIndex={0}>
            <div className="row g-4">
              <div className="col-lg-4">
                <h2 className="mb-1">Smart reorder planner</h2>
                <p className="small text-body-secondary mb-3">
                  Recommended order: <strong className="num">{opt.snappedPoQty} items</strong> ({opt.containerFillPct40Hc}% of a 40ft container).
                </p>
                <div className="mb-3">
                  <label htmlFor="cat-sel" className="form-label small fw-semibold">Sport category</label>
                  <select id="cat-sel" className="form-select" value={category} onChange={(e) => setCategory(e.target.value as typeof category)}>
                    <option value="Footwear">Running shoes</option>
                    <option value="Padel">Padel rackets</option>
                    <option value="Triathlon">Triathlon wetsuits</option>
                    <option value="Football">Match footballs</option>
                  </select>
                </div>
                <div className="mb-3">
                  <label htmlFor="month-sel" className="form-label small fw-semibold">Season</label>
                  <select id="month-sel" className="form-select" value={monthIdx} onChange={(e) => setMonthIdx(Number(e.target.value))}>
                    <option value={4}>May (summer peak)</option>
                    <option value={8}>September (club season)</option>
                    <option value={11}>December</option>
                  </select>
                </div>
                <button type="button" className="btn btn-outline-secondary" disabled={loading || !canOptimize} onClick={runOptimize}>
                  {canOptimize ? "Update reorder plan" : "Reorder view only"}
                </button>
              </div>
              <div className="col-lg-8">
                <div className="table-responsive border rounded" tabIndex={0}>
                  <table className="table table-hover align-middle mb-0">
                    <caption className="visually-hidden">Recommended units to order per shoe size</caption>
                    <thead>
                      <tr>
                        <th scope="col">Shoe size</th>
                        <th scope="col" className="text-end">Share of sales</th>
                        <th scope="col" className="text-end">Units to order</th>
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
        title={form.mode === "create" ? "Add product size" : `Edit ${form.sku} (${form.size})`}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={saveForm} noValidate>
          <GovErrorSummary errors={formErrors} />
          <div className="row g-3">
            <div className="col-md-4">
              <ValidatedField id="inv-sku" label="SKU code" hint="Letters, digits, hyphens" error={errorFor("inv-sku")}>
                <input
                  id="inv-sku"
                  className={`form-control num ${errorFor("inv-sku") ? "is-invalid" : ""}`}
                  required
                  disabled={form.mode === "edit"}
                  aria-invalid={Boolean(errorFor("inv-sku"))}
                  value={form.sku}
                  onChange={(e) => setForm({ ...form, sku: e.target.value })}
                  placeholder="RUN-TRAIL-02"
                />
              </ValidatedField>
            </div>
            <div className="col-md-8">
              <ValidatedField id="inv-title" label="Product name" error={errorFor("inv-title")}>
                <input
                  id="inv-title"
                  className={`form-control ${errorFor("inv-title") ? "is-invalid" : ""}`}
                  required
                  aria-invalid={Boolean(errorFor("inv-title"))}
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="Harbor Trail Runner"
                />
              </ValidatedField>
            </div>
            <div className="col-md-4">
              <label htmlFor="inv-cat" className="form-label small fw-semibold mb-1">Category</label>
              <select id="inv-cat" className="form-select" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                <option value="Footwear">Footwear</option>
                <option value="Padel">Padel</option>
                <option value="Triathlon">Triathlon</option>
                <option value="Football">Football</option>
                <option value="Apparel">Apparel</option>
              </select>
            </div>
            <div className="col-md-4">
              <label htmlFor="inv-size" className="form-label small fw-semibold mb-1">Size</label>
              <input id="inv-size" className="form-control" required disabled={form.mode === "edit"} value={form.size} onChange={(e) => setForm({ ...form, size: e.target.value })} />
            </div>
            <div className="col-md-4">
              <label htmlFor="inv-color" className="form-label small fw-semibold mb-1">Color</label>
              <input id="inv-color" className="form-control" required disabled={form.mode === "edit"} value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} />
            </div>
            <div className="col-md-4">
              <label htmlFor="inv-bin" className="form-label small fw-semibold mb-1">Shelf bin</label>
              <input id="inv-bin" className="form-control num" required value={form.warehouseBin} onChange={(e) => setForm({ ...form, warehouseBin: e.target.value })} />
            </div>
            <div className="col-md-4">
              <label htmlFor="inv-zone" className="form-label small fw-semibold mb-1">ABC zone</label>
              <select id="inv-zone" className="form-select" value={form.abcZone} onChange={(e) => setForm({ ...form, abcZone: e.target.value as "A" | "B" | "C" })}>
                <option value="A">Zone A (fast)</option>
                <option value="B">Zone B (medium)</option>
                <option value="C">Zone C (slow)</option>
              </select>
            </div>
            <div className="col-md-4">
              <ValidatedField id="inv-msrp" label="Unit MSRP (EUR)" error={errorFor("inv-msrp")}>
                <input
                  id="inv-msrp"
                  type="text"
                  inputMode="decimal"
                  className={`form-control num ${errorFor("inv-msrp") ? "is-invalid" : ""}`}
                  required
                  aria-invalid={Boolean(errorFor("inv-msrp"))}
                  value={form.msrpExVatEur}
                  onChange={(e) => setForm({ ...form, msrpExVatEur: e.target.value })}
                />
              </ValidatedField>
            </div>
            <div className="col-md-6">
              <ValidatedField
                id="inv-qty"
                label={form.mode === "create" ? "Initial stock quantity" : "Stock adjustment (+/-)"}
                hint={form.mode === "create" ? "Positive whole integer (1 to 50,000)" : "Whole integer delta"}
                error={errorFor("inv-qty")}
              >
                <input
                  id="inv-qty"
                  type="number"
                  required
                  step={1}
                  min={form.mode === "create" ? 1 : -100000}
                  max={form.mode === "create" ? 50000 : 100000}
                  className={`form-control num ${errorFor("inv-qty") ? "is-invalid" : ""}`}
                  aria-invalid={Boolean(errorFor("inv-qty"))}
                  value={form.mode === "create" ? form.onHand : form.onHandDelta}
                  onChange={(e) =>
                    form.mode === "create"
                      ? setForm({ ...form, onHand: Number(e.target.value) })
                      : setForm({ ...form, onHandDelta: Number(e.target.value) })
                  }
                />
              </ValidatedField>
            </div>
          </div>
          <div className="d-flex justify-content-end gap-2 mt-4">
            <button type="button" className="btn btn-outline-secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {form.mode === "create" ? "Save product" : "Save changes"}
            </button>
          </div>
        </form>
      </CrudModal>
    </ErpShell>
  );
}
