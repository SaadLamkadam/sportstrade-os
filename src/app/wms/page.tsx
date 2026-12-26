"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRightLeft, MapPin, Plus, Route, ScanLine, Truck } from "lucide-react";
import { ErpShell } from "@/components/ErpShell";
import { useTrade } from "@/components/TradeProvider";
import { CrudModal } from "@/components/CrudTableControls";
import { EnterpriseDataTable, type DataTableColumn } from "@/components/EnterpriseDataTable";
import { GovErrorSummary, PageHeaderCard, ValidatedField, type FieldValidationError } from "@/components/FormControls";
import { canRole } from "@/lib/auth/rbac";

export default function WmsPage() {
  const { snap, role, loading, callApi } = useTrade();
  const canWave = canRole(role, "wms:wave");
  const canPickPack = canRole(role, "wms:pick-pack");
  const canGradeReturns = canRole(role, "returns:grade");

  const [note, setNote] = useState<string | null>(null);
  const [noteTone, setNoteTone] = useState<"success" | "warning" | "danger">("success");
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    orderId: "ORD-B2B-904",
    sku: "RUN-CARB-01",
    size: "EU 42",
    color: "Harbor Teal",
    qty: 4,
    warehouseBin: "HF-A01-02",
    zone: "A" as "A" | "B" | "C",
    aisle: 1,
    bay: 2,
  });

  // Mobile scan state + Web Audio feedback + hardware wedge scanner
  const [scanInput, setScanInput] = useState("");
  const [scanResult, setScanResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [scanErrors, setScanErrors] = useState<FieldValidationError[]>([]);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const wedgeBufRef = useRef<{ text: string; lastTs: number }>({ text: "", lastTs: 0 });

  const playScanFeedback = (ok: boolean) => {
    if (!soundEnabled || typeof window === "undefined") return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = ok ? "sine" : "sawtooth";
        osc.frequency.setValueAtTime(ok ? 880 : 220, ctx.currentTime);
        if (ok) osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.08);
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.14);
      }
      if ("vibrate" in navigator) {
        navigator.vibrate(ok ? [40] : [80, 40, 80]);
      }
    } catch {
      // Ignore audio autoplay blocks in headless browsers
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName ?? "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const now = Date.now();
      if (now - wedgeBufRef.current.lastTs > 80) {
        wedgeBufRef.current.text = "";
      }
      wedgeBufRef.current.lastTs = now;
      if (e.key === "Enter" && wedgeBufRef.current.text.length >= 4) {
        const code = wedgeBufRef.current.text;
        wedgeBufRef.current.text = "";
        setScanInput(code);
        const match = (snap?.inventory ?? []).find(
          (v) =>
            v.sku.toUpperCase() === code.toUpperCase() ||
            v.warehouseBin.toUpperCase() === code.toUpperCase() ||
            (v.ean13 ?? "").toUpperCase() === code.toUpperCase(),
        );
        playScanFeedback(Boolean(match));
        setScanResult(
          match
            ? { ok: true, message: `Wedge scan verified ${match.sku} (${match.size}) in ${match.warehouseBin}.` }
            : { ok: false, message: `Wedge scan mismatch for "${code}".` },
        );
      } else if (e.key.length === 1) {
        wedgeBufRef.current.text += e.key;
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snap?.inventory, soundEnabled]);

  const picks = snap?.wavePreview.orderedPicks ?? [];
  const rmas = snap?.rmas ?? [];
  const misSlottedCount = (snap?.slotting ?? []).filter((s) => s.misSlotted).length;

  const releaseWave = async () => {
    const res = await callApi("Release pick wave", "/api/v1/wms/waves", {
      method: "POST",
      body: { waveId: "WAVE-HF-2026-12A" },
    });
    if (!res.ok) {
      setNoteTone("danger");
      setNote(String(res.detail ?? "Could not release pick wave."));
      return;
    }
    setNoteTone("success");
    setNote("Pick wave released to Hal Far warehouse floor (serpentine route saves 42.2% walking distance).");
  };

  const gradeRmaRow = async (
    rma: (typeof rmas)[number],
    grade: "GRADE_A_RESTOCK" | "GRADE_B_REFURBISH" | "GRADE_C_DEFECT_CLAIM",
    label: string,
  ) => {
    const res = await callApi(`${label} (${rma.id})`, "/api/v1/returns/grade", {
      method: "POST",
      body: {
        rmaNumber: rma.id,
        sku: rma.sku,
        size: rma.size,
        color: rma.color,
        quantity: rma.quantity,
        grade,
      },
    });
    if (!res.ok) {
      setNoteTone("danger");
      setNote(String(res.detail ?? "Return grading rejected."));
      return;
    }
    const d = res.decision as { summary?: string } | undefined;
    setNoteTone("success");
    setNote(d?.summary ?? `Graded ${rma.id}: ${label}.`);
  };

  const savePick = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await callApi("Save pick line", "/api/v1/records", {
      method: "POST",
      body: { entity: "picks", data: { ...form, qty: Number(form.qty), aisle: Number(form.aisle), bay: Number(form.bay) } },
    });
    if (!res.ok) {
      setNoteTone("danger");
      setNote(String(res.detail ?? "Could not save pick line."));
      return;
    }
    setNoteTone("success");
    setNote(`Saved pick line ${form.orderId} (${form.sku}).`);
    setModalOpen(false);
  };

  const deletePick = async (orderId: string, sku: string) => {
    const res = await callApi("Delete pick line", "/api/v1/records", {
      method: "DELETE",
      body: { entity: "picks", data: { orderId, sku } },
    });
    if (!res.ok) {
      setNoteTone("danger");
      setNote(String(res.detail ?? "Could not delete pick line."));
      return;
    }
    setNoteTone("success");
    setNote(`Removed pick line ${orderId} (${sku}).`);
  };

  const handleBarcodeScan = (e: React.FormEvent) => {
    e.preventDefault();
    const code = scanInput.trim().toUpperCase();
    setScanErrors([]);
    if (code.length < 3) {
      setScanErrors([
        {
          fieldId: "wms-scan-input",
          label: "Barcode or bin",
          what: "Scan value is too short.",
          why: "Valid EAN-13, SKU, or shelf bin codes have at least 3 characters.",
          fix: "Scan a barcode or enter e.g. 5350042100414, RUN-CARB-01, or HF-A01-02.",
        },
      ]);
      setScanResult(null);
      return;
    }

    const match = (snap?.inventory ?? []).find(
      (v) =>
        v.sku.toUpperCase() === code ||
        v.warehouseBin.toUpperCase() === code ||
        (v.ean13 ?? "").toUpperCase() === code,
    );
    if (!match) {
      playScanFeedback(false);
      setScanResult({
        ok: false,
        message: `No matching SKU, EAN-13, or bin found for "${code}". Check the label and scan again.`,
      });
      return;
    }
    playScanFeedback(true);
    setScanResult({
      ok: true,
      message: `Verified ${match.sku} (${match.size} / ${match.color}) in bin ${match.warehouseBin}. Ready to pick (${match.available} available).`,
    });
  };

  type PickRow = (typeof picks)[number];
  const pickColumns: DataTableColumn<PickRow>[] = [
    {
      id: "order",
      header: "Order",
      sortable: true,
      sortValue: (p) => p.orderId,
      exportValue: (p) => p.orderId,
      cell: (p) => <span className="num fw-semibold">{p.orderId}</span>,
    },
    {
      id: "bin",
      header: "Shelf bin",
      sortable: true,
      sortValue: (p) => `${p.zone}-${p.warehouseBin}`,
      exportValue: (p) => `${p.warehouseBin} (${p.zone})`,
      cell: (p) => <span className="num">{p.warehouseBin} ({p.zone})</span>,
    },
    {
      id: "product",
      header: "SKU / Size",
      sortable: true,
      sortValue: (p) => `${p.sku}-${p.size}`,
      exportValue: (p) => `${p.sku} (${p.size})`,
      cell: (p) => `${p.sku} (${p.size})`,
    },
    {
      id: "qty",
      header: "Qty",
      align: "end",
      sortable: true,
      sortValue: (p) => p.qty,
      exportValue: (p) => p.qty,
      cell: (p) => <span className="fw-semibold">{p.qty}</span>,
    },
    ...(canPickPack
      ? [
          {
            id: "actions",
            header: "Actions",
            align: "end" as const,
            cell: (p: PickRow) => (
              <div className="d-inline-flex gap-2">
                <button
                  type="button"
                  className="btn btn-outline-secondary btn-sm-table"
                  onClick={() => {
                    setForm({
                      orderId: p.orderId,
                      sku: p.sku,
                      size: p.size,
                      color: p.color,
                      qty: p.qty,
                      warehouseBin: p.warehouseBin,
                      zone: p.zone === "B" || p.zone === "C" ? p.zone : "A",
                      aisle: p.aisle,
                      bay: p.bay,
                    });
                    setModalOpen(true);
                  }}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="btn btn-outline-secondary btn-sm-table"
                  disabled={loading}
                  onClick={() => deletePick(p.orderId, p.sku)}
                >
                  Delete
                </button>
              </div>
            ),
          },
        ]
      : []),
  ];

  type RmaRow = (typeof rmas)[number];
  const rmaColumns: DataTableColumn<RmaRow>[] = [
    {
      id: "id",
      header: "RMA ID",
      sortable: true,
      sortValue: (r) => r.id,
      exportValue: (r) => r.id,
      cell: (r) => <span className="num fw-semibold">{r.id}</span>,
    },
    {
      id: "orderId",
      header: "Order",
      sortable: true,
      sortValue: (r) => r.orderId,
      exportValue: (r) => r.orderId,
      cell: (r) => (
        <Link href={`/orders/${r.orderId}`} className="num text-decoration-none">
          {r.orderId}
        </Link>
      ),
    },
    {
      id: "sku",
      header: "SKU / Size",
      sortable: true,
      sortValue: (r) => `${r.sku}-${r.size}`,
      exportValue: (r) => `${r.sku} (${r.size})`,
      cell: (r) => `${r.sku} (${r.size})`,
    },
    {
      id: "qty",
      header: "Qty",
      align: "end",
      sortable: true,
      sortValue: (r) => r.quantity,
      exportValue: (r) => r.quantity,
      cell: (r) => r.quantity,
    },
    {
      id: "status",
      header: "Status",
      sortable: true,
      sortValue: (r) => r.status,
      exportValue: (r) => r.status,
      cell: (r) => (
        <span className={`st-status ${r.status === "GRADED_CLOSED" ? "st-tone-teal" : "st-tone-amber"}`}>
          {r.status.replaceAll("_", " ")}
        </span>
      ),
    },
    ...(canGradeReturns
      ? [
          {
            id: "actions",
            header: "Grade return",
            align: "end" as const,
            cell: (r: RmaRow) =>
              r.status === "GRADED_CLOSED" ? (
                <span className="small text-body-secondary">{r.grade ?? "Closed"}</span>
              ) : (
                <div className="d-inline-flex flex-wrap gap-1 justify-content-end">
                  <button
                    type="button"
                    className="btn btn-outline-secondary btn-sm-table"
                    disabled={loading}
                    onClick={() => gradeRmaRow(r, "GRADE_A_RESTOCK", "Grade A restock")}
                  >
                    Grade A
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline-secondary btn-sm-table"
                    disabled={loading}
                    onClick={() => gradeRmaRow(r, "GRADE_B_REFURBISH", "Grade B outlet")}
                  >
                    Grade B
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline-secondary btn-sm-table"
                    disabled={loading}
                    onClick={() => gradeRmaRow(r, "GRADE_C_DEFECT_CLAIM", "Grade C claim")}
                  >
                    Grade C
                  </button>
                </div>
              ),
          },
        ]
      : []),
  ];

  return (
    <ErpShell breadcrumb="Picking & Returns">
      <PageHeaderCard
        title="Warehouse picking and returns"
        description="Manage Hal Far pick waves, handheld barcode scan checks, and order-linked RMA grading."
        primaryAction={
          canWave ? (
            <button type="button" className="btn btn-primary" disabled={loading} onClick={releaseWave}>
              Release pick wave
            </button>
          ) : undefined
        }
        secondaryActions={
          canPickPack ? (
            <button
              type="button"
              className="btn btn-outline-secondary"
              disabled={loading}
              onClick={() => {
                setForm({
                  orderId: `ORD-B2B-${Date.now().toString().slice(-3)}`,
                  sku: "RUN-CARB-01",
                  size: "EU 42",
                  color: "Harbor Teal",
                  qty: 4,
                  warehouseBin: "HF-A01-02",
                  zone: "A",
                  aisle: 1,
                  bay: 2,
                });
                setModalOpen(true);
              }}
            >
              <Plus size={16} aria-hidden="true" />
              <span>Add pick line</span>
            </button>
          ) : (
            <span className="st-status st-tone-neutral">Read-only view ({role} role)</span>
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

      <section className="row g-3 mb-3" aria-label="Warehouse summary">
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Wave lines</div>
              <div className="fs-3 fw-bold num">{picks.length}</div>
              <div className="small text-body-secondary">Active picks</div>
            </div>
            <span className="st-kpi-icon st-tone-cobalt" aria-hidden="true"><Truck size={20} /></span>
          </div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Optimized walk</div>
              <div className="fs-3 fw-bold num">{snap?.wavePreview.estimatedTravelMetersSerpentine ?? 52}m</div>
              <div className="small text-body-secondary">Down from 90m</div>
            </div>
            <span className="st-kpi-icon st-tone-teal" aria-hidden="true"><Route size={20} /></span>
          </div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Walking saved</div>
              <div className="fs-3 fw-bold num">{snap?.wavePreview.travelReductionPct ?? 42.2}%</div>
              <div className="small text-body-secondary">Serpentine path</div>
            </div>
            <span className="st-kpi-icon st-tone-teal" aria-hidden="true"><MapPin size={20} /></span>
          </div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Shelf moves</div>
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
                Pick wave queue
              </button>
            </li>
            <li className="nav-item" role="presentation">
              <button className="nav-link" id="scan-tab" data-bs-toggle="tab" data-bs-target="#scan-pane" type="button" role="tab" aria-controls="scan-pane" aria-selected="false">
                Mobile scan (360px)
              </button>
            </li>
            <li className="nav-item" role="presentation">
              <button className="nav-link" id="rma-tab" data-bs-toggle="tab" data-bs-target="#rma-pane" type="button" role="tab" aria-controls="rma-pane" aria-selected="false">
                Order-linked returns ({rmas.length})
              </button>
            </li>
          </ul>
        </div>

        <div className="card-body st-band-workspace tab-content">
          <div className="tab-pane fade show active" id="wave-pane" role="tabpanel" aria-labelledby="wave-tab" tabIndex={0}>
            <EnterpriseDataTable
              idPrefix="wms-picks"
              caption="Ordered warehouse pick wave queue"
              rows={picks}
              getRowId={(p) => `${p.orderId}-${p.sku}-${p.size}`}
              columns={pickColumns}
              searchLabel="Search order or shelf bin"
              searchPlaceholder="HF-A01 or RUN-CARB"
              searchText={(p) => `${p.orderId} ${p.sku} ${p.warehouseBin} ${p.size}`}
              exportFilename="sportstrade-pick-wave.csv"
              initialSortId="bin"
              filters={[
                {
                  id: "zone",
                  label: "Zone",
                  options: [
                    { value: "ALL", label: "All zones" },
                    { value: "A", label: "Zone A" },
                    { value: "B", label: "Zone B" },
                    { value: "C", label: "Zone C" },
                  ],
                  predicate: (p, val) => p.zone === val,
                },
              ]}
            />
          </div>

          <div className="tab-pane fade" id="scan-pane" role="tabpanel" aria-labelledby="scan-tab" tabIndex={0}>
            <div className="row g-3 align-items-start">
              <div className="col-12 col-lg-6">
                <h2 className="h5 mb-2 d-flex align-items-center gap-2">
                  <ScanLine size={18} aria-hidden="true" />
                  <span>Handheld barcode verification</span>
                </h2>
                <p className="small text-body-secondary mb-3">
                  Optimized for 360px mobile scanners. Scan or enter an EAN-13 barcode, SKU, or Hal Far bin code.
                </p>

                <GovErrorSummary errors={scanErrors} />

                <form onSubmit={handleBarcodeScan} className="mb-3">
                  <ValidatedField
                    id="wms-scan-input"
                    label="Barcode, SKU, or bin code"
                    hint="Example: 5350042100414 or HF-A01-02"
                    error={scanErrors[0] ?? null}
                  >
                    <input
                      id="wms-scan-input"
                      type="text"
                      className={`form-control num ${scanErrors.length ? "is-invalid" : ""}`}
                      aria-invalid={scanErrors.length > 0}
                      value={scanInput}
                      onChange={(e) => setScanInput(e.target.value)}
                      placeholder="Scan or type code"
                    />
                  </ValidatedField>
                  <div className="d-flex flex-wrap gap-2 mt-3">
                    <button type="submit" className="btn btn-primary">
                      Verify barcode
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline-secondary"
                      onClick={() => setScanInput("5350042100414")}
                    >
                      Use sample EAN-13
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline-secondary"
                      aria-pressed={soundEnabled}
                      onClick={() => setSoundEnabled((v) => !v)}
                    >
                      Sound feedback: {soundEnabled ? "On" : "Off"}
                    </button>
                  </div>
                </form>

                {scanResult && (
                  <div
                    className={`alert ${scanResult.ok ? "alert-success" : "alert-danger"} small`}
                    role="status"
                  >
                    {scanResult.message}
                  </div>
                )}
              </div>

              <div className="col-12 col-lg-6">
                <div className="border rounded p-3 bg-white text-center">
                  <div className="small fw-semibold text-dark mb-2">Sample EAN-13 Bin Label (RUN-CARB-01 / EU 41)</div>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/api/v1/barcodes?type=ean13&value=5350042100414"
                    alt="EAN-13 barcode 5350042100414"
                    className="img-fluid"
                    style={{ maxHeight: "92px" }}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="tab-pane fade" id="rma-pane" role="tabpanel" aria-labelledby="rma-tab" tabIndex={0}>
            <p className="small text-body-secondary mb-3">
              Every return is linked to a shipped order with quantity caps. To open a new return, open any shipped order in{" "}
              <Link href="/orders">Orders and invoicing</Link>.
            </p>
            <EnterpriseDataTable
              idPrefix="wms-rma"
              caption="Order-linked RMA queue"
              rows={rmas}
              getRowId={(r) => r.id}
              columns={rmaColumns}
              searchLabel="Search RMA or order"
              searchPlaceholder="RMA-2026 or OMN-2026"
              searchText={(r) => `${r.id} ${r.orderId} ${r.sku} ${r.reason}`}
              exportFilename="sportstrade-rmas.csv"
              initialSortId="id"
              initialSortDir="desc"
              filters={[
                {
                  id: "status",
                  label: "Status",
                  options: [
                    { value: "ALL", label: "All statuses" },
                    { value: "REQUESTED", label: "Requested" },
                    { value: "RECEIVED", label: "Received" },
                    { value: "GRADED_CLOSED", label: "Graded closed" },
                  ],
                  predicate: (r, val) => r.status === val,
                },
              ]}
            />
          </div>
        </div>
      </section>

      <CrudModal open={modalOpen} title={`Save pick line ${form.orderId}`} onClose={() => setModalOpen(false)}>
        <form onSubmit={savePick}>
          <div className="row g-3">
            <div className="col-md-6">
              <label htmlFor="pk-order" className="form-label small fw-semibold">Order ID</label>
              <input id="pk-order" className="form-control" required value={form.orderId} onChange={(e) => setForm({ ...form, orderId: e.target.value })} />
            </div>
            <div className="col-md-6">
              <label htmlFor="pk-sku" className="form-label small fw-semibold">SKU code</label>
              <input id="pk-sku" className="form-control" required value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} />
            </div>
            <div className="col-md-4">
              <label htmlFor="pk-bin" className="form-label small fw-semibold">Shelf bin</label>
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
              <label htmlFor="pk-qty" className="form-label small fw-semibold">Quantity</label>
              <input id="pk-qty" type="number" min={1} step={1} className="form-control num" value={form.qty} onChange={(e) => setForm({ ...form, qty: Number(e.target.value) })} />
            </div>
          </div>
          <div className="d-flex justify-content-end gap-2 mt-4">
            <button type="button" className="btn btn-outline-secondary" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={loading}>Save pick line</button>
          </div>
        </form>
      </CrudModal>
    </ErpShell>
  );
}
