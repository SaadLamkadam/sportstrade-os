"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Download, PackageCheck, RotateCcw, Truck } from "lucide-react";
import { ErpShell } from "@/components/ErpShell";
import { useTrade } from "@/components/TradeProvider";
import { formatEur } from "@/components/EnterpriseDataTable";
import { canRole } from "@/lib/auth/rbac";

const STEPS = [
  "CONFIRMED",
  "PICKING",
  "PACKED",
  "SHIPPED",
  "INVOICED",
  "PAID",
] as const;

export default function OrderDetailPage() {
  const params = useParams<{ id: string }>();
  const orderId = String(params?.id ?? "");
  const { snap, role, loading, callApi } = useTrade();
  const [note, setNote] = useState<string | null>(null);
  const [noteTone, setNoteTone] = useState<"success" | "warning" | "danger">("success");
  const [boxCount, setBoxCount] = useState(1);
  const [weightKg, setWeightKg] = useState(1.8);
  const [carrier, setCarrier] = useState("DHL Express MT");
  const [trackingNo, setTrackingNo] = useState("");
  const [rmaQty, setRmaQty] = useState(1);
  const [rmaReason, setRmaReason] = useState("Size exchange requested by customer");

  const order = (snap?.orders ?? []).find((o) => o.id === orderId);
  const linkedRmas = (snap?.rmas ?? []).filter((r) => r.orderId === orderId);

  const canApprove = canRole(role, "orders:approve");
  const canFulfill = canRole(role, "orders:fulfill");
  const canInvoice = canRole(role, "orders:invoice");
  const canRequestRma = canRole(role, "returns:request");
  const isRetailer = role === "retailer";

  if (!order) {
    return (
      <ErpShell breadcrumb={`Order ${orderId}`}>
        <div className="card shadow-sm st-band-workspace">
          <h1 className="mb-2">Order not found</h1>
          <p className="text-body-secondary mb-3">
            No order with ID <strong>{orderId}</strong> exists in the current sandbox snapshot.
          </p>
          <Link href="/orders" className="btn btn-primary">
            Back to orders
          </Link>
        </div>
      </ErpShell>
    );
  }

  const stepIndex = STEPS.indexOf(order.status as (typeof STEPS)[number]);
  const canOpenRma = ["SHIPPED", "INVOICED", "PAID"].includes(order.status);

  const runTransition = async (event: string, label: string, extra?: Record<string, unknown>) => {
    const res = await callApi(`${label} ${order.id}`, "/api/v1/orders/transition", {
      method: "POST",
      body: { orderId: order.id, event, ...extra },
    });
    if (!res.ok) {
      setNoteTone(res.code === "ST-1013" ? "warning" : "danger");
      setNote(String(res.detail ?? `Action "${label}" blocked.`));
      return;
    }
    setNoteTone("success");
    setNote(`${label} complete. Order ${order.id} is now ${String((res.order as { status?: string })?.status ?? "updated")}.`);
  };

  const submitRma = async (e: React.FormEvent) => {
    e.preventDefault();
    const firstLine = order.lines[0];
    if (!firstLine) return;
    const res = await callApi(`Request RMA for ${order.id}`, "/api/v1/returns/request", {
      method: "POST",
      body: {
        orderId: order.id,
        sku: firstLine.sku,
        size: firstLine.size,
        color: firstLine.color,
        quantity: Number(rmaQty),
        reason: rmaReason,
      },
    });
    if (!res.ok) {
      setNoteTone("danger");
      setNote(String(res.detail ?? "Could not create return request."));
      return;
    }
    setNoteTone("success");
    setNote(`Created order-linked return ${String((res.rma as { id?: string })?.id ?? "")} for ${order.id}.`);
  };

  return (
    <ErpShell breadcrumb={order.id}>
      <section className="card shadow-sm mb-3 st-band-compact" aria-label="Order header">
        <div className="row g-3 align-items-center">
          <div className="col-lg-7">
            <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
              <h1 className="mb-0 num">{order.id}</h1>
              <span className="st-status st-tone-cobalt">{order.status.replaceAll("_", " ")}</span>
              <span className="st-status st-tone-neutral">Demo sandbox</span>
            </div>
            <p className="text-body-secondary mb-0">
              {order.shopName} | {order.customerName} | Tax code: {order.taxCode ?? "MT_VAT_18"}
            </p>
          </div>
          <div className="col-lg-5 d-flex flex-wrap gap-2 justify-content-lg-end st-header-actions">
            {order.status === "HOLD_REVIEW" && canApprove && (
              <button type="button" className="btn btn-primary" disabled={loading} onClick={() => runTransition("APPROVE_ORDER", "Approve held order")}>
                Approve held order
              </button>
            )}
            {order.status === "CONFIRMED" && canFulfill && (
              <button type="button" className="btn btn-primary" disabled={loading} onClick={() => runTransition("ASSIGN_WAVE", "Assign pick wave")}>
                Assign pick wave
              </button>
            )}
            {order.status === "PICKING" && canFulfill && (
              <button type="button" className="btn btn-primary" disabled={loading} onClick={() => runTransition("PACK_ORDER", "Pack order", { boxCount, weightKg })}>
                <PackageCheck size={16} aria-hidden="true" />
                <span>Pack order</span>
              </button>
            )}
            {order.status === "PACKED" && canFulfill && (
              <button type="button" className="btn btn-primary" disabled={loading} onClick={() => runTransition("SHIP_ORDER", "Ship order", { carrier, trackingNo: trackingNo || undefined })}>
                <Truck size={16} aria-hidden="true" />
                <span>Ship order</span>
              </button>
            )}
            {order.status === "SHIPPED" && canInvoice && (
              <button type="button" className="btn btn-primary" disabled={loading} onClick={() => runTransition("ISSUE_INVOICE", "Issue VAT invoice")}>
                Issue VAT invoice
              </button>
            )}
            {order.status === "INVOICED" && canInvoice && (
              <button type="button" className="btn btn-primary" disabled={loading} onClick={() => runTransition("RECORD_PAYMENT", "Record payment")}>
                Record payment
              </button>
            )}
            <a href={`/api/v1/orders/${order.id}/invoice.pdf`} target="_blank" rel="noreferrer" className="btn btn-outline-secondary">
              <Download size={16} aria-hidden="true" />
              <span>Download PDF invoice</span>
            </a>
            <a href={`/api/v1/orders/${order.id}/label`} target="_blank" rel="noreferrer" className="btn btn-outline-secondary">
              <span>Print 4x6 label</span>
            </a>
            <Link href="/orders" className="btn btn-outline-secondary">
              <ArrowLeft size={16} aria-hidden="true" />
              <span>All orders</span>
            </Link>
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

      {/* Strict 6-step fulfillment stepper */}
      <section className="card shadow-sm mb-3 st-band-compact" aria-label="Fulfillment progress">
        <div className="d-flex flex-wrap gap-2 align-items-center justify-content-between">
          {STEPS.map((st, idx) => {
            const done = stepIndex >= idx;
            const current = order.status === st;
            return (
              <div
                key={st}
                className={`st-status ${current ? "st-tone-cobalt" : done ? "st-tone-teal" : "st-tone-neutral"}`}
                aria-current={current ? "step" : undefined}
              >
                {idx + 1}. {st.charAt(0) + st.slice(1).toLowerCase()}
              </div>
            );
          })}
        </div>
        <div className="small text-body-secondary mt-2">
          Fulfillment gate: Shipping is blocked until an order is picked and packed with box weight and SSCC-18 label.
        </div>
      </section>

      <div className="row g-3 mb-3">
        <div className="col-lg-8">
          <div className="card shadow-sm st-band-workspace h-100">
            <h2 className="h5 mb-3">Order line items</h2>
            <div className="table-responsive border rounded" tabIndex={0}>
              <table className="table table-hover align-middle mb-0">
                <caption className="visually-hidden">Line items for order {order.id}</caption>
                <thead>
                  <tr>
                    <th scope="col">SKU</th>
                    <th scope="col">Size / Color</th>
                    <th scope="col" className="text-end">Qty</th>
                    <th scope="col" className="text-end">Unit price</th>
                    <th scope="col" className="text-end">Line total</th>
                  </tr>
                </thead>
                <tbody>
                  {order.lines.map((l) => (
                    <tr key={`${l.sku}-${l.size}-${l.color}`}>
                      <td className="num fw-semibold">{l.sku}</td>
                      <td>{l.size} / {l.color}</td>
                      <td className="num text-end">{l.quantity}</td>
                      <td className="num text-end">{formatEur(l.unitPriceEur)}</td>
                      <td className="num text-end fw-semibold">{formatEur(Number(l.unitPriceEur) * l.quantity)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="table-light">
                  <tr>
                    <th scope="row" colSpan={4} className="text-end">Subtotal (ex VAT)</th>
                    <td className="num text-end">{formatEur(order.subtotalExVatEur)}</td>
                  </tr>
                  <tr>
                    <th scope="row" colSpan={4} className="text-end">VAT</th>
                    <td className="num text-end">{formatEur(order.vatEur)}</td>
                  </tr>
                  <tr className="fw-bold">
                    <th scope="row" colSpan={4} className="text-end">Total (inc VAT)</th>
                    <td className="num text-end">{formatEur(order.totalIncVatEur)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
            {!isRetailer && (
              <div className="small text-body-secondary mt-3 num">
                Internal realized margin: <strong>{formatEur(order.realizedMarginEur)}</strong> ({order.pocketMarginPct}%)
              </div>
            )}
          </div>
        </div>

        <div className="col-lg-4">
          <div className="card shadow-sm st-band-workspace h-100">
            <h2 className="h5 mb-3">Shipping &amp; pack details</h2>
            <dl className="small mb-3">
              <dt className="text-body-secondary">Ship to</dt>
              <dd>{order.shippingAddress ?? "Hal Far / Malta Direct Dispatch"}</dd>
              <dt className="text-body-secondary">Payment status</dt>
              <dd><span className={`st-status ${order.paymentStatus === "PAID" ? "st-tone-teal" : "st-tone-amber"}`}>{order.paymentStatus ?? "UNPAID"}</span></dd>
              <dt className="text-body-secondary">Invoice</dt>
              <dd className="num">{order.invoiceNo ?? "Not yet issued"}</dd>
              <dt className="text-body-secondary">Carrier / Tracking</dt>
              <dd className="num">{order.trackingNo ? `${order.carrier ?? "DHL"} (${order.trackingNo})` : "Pending pack & dispatch"}</dd>
            </dl>

            {order.status === "PICKING" && canFulfill && (
              <div className="border-top pt-3 mb-3">
                <div className="row g-2">
                  <div className="col-6">
                    <label htmlFor="pack-boxes" className="form-label small fw-semibold mb-1">Boxes</label>
                    <input id="pack-boxes" type="number" min={1} max={50} className="form-control num" value={boxCount} onChange={(e) => setBoxCount(Number(e.target.value))} />
                  </div>
                  <div className="col-6">
                    <label htmlFor="pack-weight" className="form-label small fw-semibold mb-1">Weight (kg)</label>
                    <input id="pack-weight" type="number" min={0.1} step={0.1} className="form-control num" value={weightKg} onChange={(e) => setWeightKg(Number(e.target.value))} />
                  </div>
                </div>
              </div>
            )}

            {order.status === "PACKED" && canFulfill && (
              <div className="border-top pt-3 mb-3">
                <div className="mb-2">
                  <label htmlFor="ship-carrier" className="form-label small fw-semibold mb-1">Carrier</label>
                  <input id="ship-carrier" className="form-control" value={carrier} onChange={(e) => setCarrier(e.target.value)} />
                </div>
                <div>
                  <label htmlFor="ship-track" className="form-label small fw-semibold mb-1">Tracking number</label>
                  <input id="ship-track" className="form-control num" placeholder="Auto-generated if blank" value={trackingNo} onChange={(e) => setTrackingNo(e.target.value)} />
                </div>
              </div>
            )}

            {order.sscc18 && (
              <div className="border rounded p-2 bg-white text-center">
                <div className="small text-dark fw-semibold mb-1">GS1-128 Carton Label (SSCC-18)</div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/v1/barcodes?type=gs1-128&value=${encodeURIComponent(order.sscc18)}&sku=${encodeURIComponent(order.lines[0]?.sku ?? "SKU")}&qty=${order.totalUnits}`}
                  alt={`GS1-128 barcode for SSCC ${order.sscc18}`}
                  className="img-fluid"
                  style={{ maxHeight: "86px" }}
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Order-linked RMA section */}
      <section className="card shadow-sm st-band-workspace" aria-label="Order returns">
        <h2 className="h5 mb-2 d-flex align-items-center gap-2">
          <RotateCcw size={18} aria-hidden="true" />
          <span>Linked returns (RMA)</span>
        </h2>

        {linkedRmas.length > 0 ? (
          <div className="table-responsive border rounded mb-3" tabIndex={0}>
            <table className="table table-hover align-middle mb-0">
              <caption className="visually-hidden">Returns linked to order {order.id}</caption>
              <thead>
                <tr>
                  <th scope="col">RMA</th>
                  <th scope="col">SKU</th>
                  <th scope="col" className="text-end">Qty</th>
                  <th scope="col">Reason</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {linkedRmas.map((r) => (
                  <tr key={r.id}>
                    <td className="num fw-semibold">{r.id}</td>
                    <td className="num">{r.sku} ({r.size})</td>
                    <td className="num text-end">{r.quantity}</td>
                    <td>{r.reason}</td>
                    <td>
                      <span className={`st-status ${r.status === "GRADED_CLOSED" ? "st-tone-teal" : "st-tone-amber"}`}>{r.status.replaceAll("_", " ")}</span>
                      {r.status === "GRADED_CLOSED" && (
                        <a
                          href={`/api/v1/returns/${r.id}/credit-note.pdf`}
                          target="_blank"
                          rel="noreferrer"
                          className="ms-2 small text-decoration-none"
                        >
                          PDF credit note
                        </a>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="small text-body-secondary mb-3">No returns opened against this order.</p>
        )}

        {canOpenRma && canRequestRma && (
          <form onSubmit={submitRma} className="row g-2 align-items-end border-top pt-3">
            <div className="col-6 col-md-2">
              <label htmlFor="rma-qty" className="form-label small fw-semibold mb-1">Return qty</label>
              <input id="rma-qty" type="number" min={1} max={order.lines[0]?.quantity ?? 1} step={1} className="form-control num" value={rmaQty} onChange={(e) => setRmaQty(Number(e.target.value))} />
            </div>
            <div className="col-12 col-md-6">
              <label htmlFor="rma-reason" className="form-label small fw-semibold mb-1">Return reason</label>
              <input id="rma-reason" className="form-control" required minLength={4} value={rmaReason} onChange={(e) => setRmaReason(e.target.value)} />
            </div>
            <div className="col-12 col-md-4">
              <button type="submit" className="btn btn-outline-secondary w-100" disabled={loading}>
                Request return (RMA)
              </button>
            </div>
          </form>
        )}
      </section>
    </ErpShell>
  );
}
