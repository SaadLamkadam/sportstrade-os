"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, ClipboardList, Truck } from "lucide-react";
import { ErpShell } from "@/components/ErpShell";
import { useTrade } from "@/components/TradeProvider";
import { DataGridToolbar, exportRowsToCsv } from "@/components/CrudTableControls";
import { canRole } from "@/lib/auth/rbac";

function statusTone(status: string) {
  if (status === "INVOICED" || status === "SHIPPED") return "st-status st-tone-teal";
  if (status === "HOLD_REVIEW" || status === "CANCELLED") return "st-status st-tone-amber";
  return "st-status st-tone-cobalt";
}

export default function OrdersPage() {
  const { snap, role, loading, callApi } = useTrade();
  const canApprove = canRole(role, "orders:approve");
  const canFulfill = canRole(role, "orders:fulfill");
  const canInvoice = canRole(role, "orders:invoice");
  const isRetailer = role === "retailer";
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [note, setNote] = useState<string | null>(null);
  const [noteTone, setNoteTone] = useState<"success" | "danger">("success");

  const orders = snap?.orders ?? [];
  const filtered = orders.filter((o) => {
    const q = search.trim().toLowerCase();
    const matchQ = !q || `${o.id} ${o.shopName} ${o.customerName} ${o.invoiceNo ?? ""}`.toLowerCase().includes(q);
    const matchS = statusFilter === "ALL" || o.status === statusFilter;
    return matchQ && matchS;
  });

  const heldCount = orders.filter((o) => o.status === "HOLD_REVIEW").length;
  const readyPickCount = orders.filter((o) => o.status === "CONFIRMED" || o.status === "PICKING").length;
  const totalMargin = orders.reduce((acc, o) => acc + Number(o.realizedMarginEur), 0);

  const runTransition = async (orderId: string, event: string, label: string) => {
    const res = await callApi(`${label} ${orderId}`, "/api/v1/orders/transition", {
      method: "POST",
      body: { orderId, event },
    });
    if (res.ok) {
      setNoteTone("success");
      setNote(`Order ${orderId} updated to ${String((res.order as { status?: string })?.status ?? "next state")}.`);
    } else {
      setNoteTone("danger");
      setNote(String(res.detail ?? "Transition blocked by role or order state."));
    }
  };

  return (
    <ErpShell breadcrumb="Orders & Invoicing">
      <section className="card shadow-sm mb-3 st-band-compact" aria-label="Orders header">
        <div className="row g-3 align-items-center">
          <div className="col-lg-8">
            <h1 className="mb-1">Omnichannel Orders &amp; Invoicing</h1>
            <p className="text-body-secondary mb-0">
              Track orders across every shop through an XState lifecycle from hold review to invoice.
            </p>
          </div>
          <div className="col-lg-4 d-flex flex-wrap gap-2 justify-content-lg-end">
            <Link href="/store/malta-athletics" className="btn btn-primary">
              Get Started: Open Flagship Store
            </Link>
          </div>
        </div>
      </section>

      {note && (
        <div className={`alert ${noteTone === "danger" ? "alert-danger" : "alert-success"} mb-3`} role="status">
          {note}
        </div>
      )}

      <section className="row g-3 mb-3" aria-label="Order summary">
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Total Orders</div>
              <div className="fs-3 fw-bold num">{orders.length}</div>
              <div className="small text-body-secondary">All shop channels.</div>
            </div>
            <span className="st-kpi-icon st-tone-cobalt" aria-hidden="true"><ClipboardList size={20} /></span>
          </div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Ready to Pick</div>
              <div className="fs-3 fw-bold num">{readyPickCount}</div>
              <div className="small text-body-secondary">In Hal Far queue.</div>
            </div>
            <span className="st-kpi-icon st-tone-teal" aria-hidden="true"><Truck size={20} /></span>
          </div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Held by Guardrails</div>
              <div className="fs-3 fw-bold num">{heldCount}</div>
              <div className="small text-body-secondary">Credit or fraud holds.</div>
            </div>
            <span className="st-kpi-icon st-tone-amber" aria-hidden="true"><AlertTriangle size={20} /></span>
          </div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Realized Margin</div>
              <div className="fs-3 fw-bold num">{isRetailer ? "Restricted" : `EUR ${totalMargin.toFixed(0)}`}</div>
              <div className="small text-body-secondary">{isRetailer ? "Internal role only." : "Net of landed cost."}</div>
            </div>
            <span className="st-kpi-icon st-tone-teal" aria-hidden="true"><CheckCircle2 size={20} /></span>
          </div>
        </div>
      </section>

      <section className="card shadow-sm st-band-workspace" aria-label="Order table">
        <DataGridToolbar
          searchId="orders-search"
          searchLabel="Search orders"
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Try OMN or Valletta"
          filters={[
            {
              id: "orders-status-filter",
              label: "Status",
              value: statusFilter,
              onChange: setStatusFilter,
              options: [
                { value: "ALL", label: "All statuses" },
                { value: "HOLD_REVIEW", label: "Hold Review" },
                { value: "CONFIRMED", label: "Confirmed" },
                { value: "PICKING", label: "Picking" },
                { value: "SHIPPED", label: "Shipped" },
                { value: "INVOICED", label: "Invoiced" },
              ],
            },
          ]}
          totalShowing={filtered.length}
          totalAll={orders.length}
          onExportCsv={() =>
            exportRowsToCsv(
              "sportstrade-orders.csv",
              ["Order ID", "Shop", "Customer", "Units", "Total EUR", "Margin %", "Status", "Invoice"],
              filtered.map((o) => [o.id, o.shopName, o.customerName, o.totalUnits, o.totalIncVatEur, o.pocketMarginPct, o.status, o.invoiceNo ?? ""]),
            )
          }
        />

        <div className="table-responsive border rounded" tabIndex={0}>
          <table className="table table-hover align-middle mb-0">
            <caption className="visually-hidden">Omnichannel order lifecycle table</caption>
            <thead>
              <tr>
                <th scope="col">Order</th>
                <th scope="col">Shop / Customer</th>
                <th scope="col" className="text-end">Total</th>
                <th scope="col" className="text-end">Margin %</th>
                <th scope="col">Status</th>
                <th scope="col" className="text-end">Next Step</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((o) => (
                <tr key={o.id}>
                  <td>
                    <div className="num fw-semibold">{o.id}</div>
                    {o.invoiceNo && <div className="small text-body-secondary num">{o.invoiceNo}</div>}
                  </td>
                  <td>
                    <div className="fw-medium">{o.shopName}</div>
                    <div className="small text-body-secondary">{o.customerName}</div>
                  </td>
                  <td className="num text-end fw-semibold">EUR {o.totalIncVatEur}</td>
                  <td className="num text-end">{isRetailer ? "Restricted" : `${o.pocketMarginPct}%`}</td>
                  <td><span className={statusTone(o.status)}>{o.status.replaceAll("_", " ")}</span></td>
                  <td className="text-end">
                    <div className="d-inline-flex gap-2">
                      {o.status === "HOLD_REVIEW" && canApprove && (
                        <button type="button" className="btn btn-outline-secondary btn-sm-table" disabled={loading} onClick={() => runTransition(o.id, "APPROVE_ORDER", "Approve")}>
                          Approve
                        </button>
                      )}
                      {(o.status === "CONFIRMED" || o.status === "PICKING") && canFulfill && (
                        <button type="button" className="btn btn-outline-secondary btn-sm-table" disabled={loading} onClick={() => runTransition(o.id, "SHIP_WAVE", "Ship")}>
                          Ship
                        </button>
                      )}
                      {o.status === "SHIPPED" && canInvoice && (
                        <button type="button" className="btn btn-outline-secondary btn-sm-table" disabled={loading} onClick={() => runTransition(o.id, "ISSUE_INVOICE", "Invoice")}>
                          Invoice
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </ErpShell>
  );
}
