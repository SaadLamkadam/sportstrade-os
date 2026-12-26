"use client";

import { useState } from "react";
import { ErpShell } from "@/components/ErpShell";
import { PageHeaderCard } from "@/components/FormControls";

interface PortalOrderView {
  order: {
    id: string;
    status: string;
    shopName: string;
    customerName: string;
    carrier: string | null;
    trackingNo: string | null;
    sscc18: string | null;
    invoiceNo: string | null;
    totalIncVatEur: string;
  };
  invoicePdfUrl: string;
  returnEligibility: Array<{
    sku: string;
    size: string;
    color: string;
    quantity: number;
    workflowType: string;
    requiresSerialNumber: boolean;
    allowBuyerRemorseRma: boolean;
    allowGradeARestock: boolean;
    canReturnNow: boolean;
  }>;
}

export default function TrackOrderPage() {
  const [orderId, setOrderId] = useState("OMN-2026-405");
  const [customerQuery, setCustomerQuery] = useState("Sliema");
  const [view, setView] = useState<PortalOrderView | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const lookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const params = new URLSearchParams({ orderId, customerQuery });
    const res = await fetch(`/api/v1/commerce/customer-portal?${params.toString()}`);
    const json = await res.json();
    if (!res.ok) {
      setView(null);
      setErrorMsg(String(json.detail ?? "Order not found."));
      return;
    }
    setView(json as PortalOrderView);
  };

  return (
    <ErpShell breadcrumb="Order Tracking & RMA">
      <PageHeaderCard
        title="Self-service order tracking and returns"
        description="Verify order status, carrier tracking, SSCC-18, VAT invoice PDF, and article-aware return eligibility."
      />

      <section className="card shadow-sm st-band-workspace mb-3" aria-label="Order lookup form">
        <form onSubmit={lookup} className="row g-3 align-items-end">
          <div className="col-md-4">
            <label htmlFor="track-order-id" className="form-label small fw-semibold">Order ID</label>
            <input id="track-order-id" className="form-control num" value={orderId} onChange={(e) => setOrderId(e.target.value)} />
          </div>
          <div className="col-md-5">
            <label htmlFor="track-customer" className="form-label small fw-semibold">Customer Name or Account Code</label>
            <input id="track-customer" className="form-control" value={customerQuery} onChange={(e) => setCustomerQuery(e.target.value)} />
          </div>
          <div className="col-md-3">
            <button type="submit" className="btn btn-primary w-100">Find order</button>
          </div>
        </form>
      </section>

      {errorMsg && (
        <div className="alert alert-warning mb-3" role="alert">{errorMsg}</div>
      )}

      {view && (
        <section className="card shadow-sm st-band-workspace" aria-label="Order tracking details">
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
            <div>
              <h2 className="h5 mb-1 num">{view.order.id} ({view.order.status})</h2>
              <p className="small text-body-secondary mb-0">
                {view.order.customerName} | {view.order.shopName} | Total EUR {view.order.totalIncVatEur}
              </p>
            </div>
            <a href={view.invoicePdfUrl} className="btn btn-outline-secondary btn-sm">
              Download VAT invoice PDF
            </a>
          </div>
          <div className="row g-2 mb-3 small">
            <div className="col-md-4"><div className="border rounded p-2"><strong>Carrier:</strong> {view.order.carrier ?? "Pending label"}</div></div>
            <div className="col-md-4"><div className="border rounded p-2 num"><strong>Tracking:</strong> {view.order.trackingNo ?? "Pending"}</div></div>
            <div className="col-md-4"><div className="border rounded p-2 num"><strong>SSCC-18:</strong> {view.order.sscc18 ?? "Pending"}</div></div>
          </div>
          <div className="table-responsive border rounded">
            <table className="table table-sm table-hover mb-0">
              <caption className="visually-hidden">Line return eligibility</caption>
              <thead>
                <tr>
                  <th scope="col">SKU</th>
                  <th scope="col">Variant</th>
                  <th scope="col">Workflow</th>
                  <th scope="col">Serial Req.</th>
                  <th scope="col">Return Eligible</th>
                </tr>
              </thead>
              <tbody>
                {view.returnEligibility.map((line) => (
                  <tr key={`${line.sku}-${line.size}`}>
                    <td className="num fw-semibold">{line.sku}</td>
                    <td>{line.size} / {line.color} (x{line.quantity})</td>
                    <td className="small">{line.workflowType}</td>
                    <td className="small">{line.requiresSerialNumber ? "Yes" : "No"}</td>
                    <td className="small">{line.canReturnNow ? (line.allowBuyerRemorseRma ? "Eligible" : "Defect only") : "Not shipped yet"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </ErpShell>
  );
}
