"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, ClipboardList, Truck } from "lucide-react";
import { ErpShell } from "@/components/ErpShell";
import { useTrade } from "@/components/TradeProvider";
import { EnterpriseDataTable, formatEur, type DataTableColumn } from "@/components/EnterpriseDataTable";
import { PageHeaderCard } from "@/components/FormControls";
import { canRole } from "@/lib/auth/rbac";

function statusTone(status: string) {
  if (status === "INVOICED" || status === "SHIPPED" || status === "PAID") return "st-status st-tone-teal";
  if (status === "HOLD_REVIEW" || status === "CANCELLED") return "st-status st-tone-amber";
  return "st-status st-tone-cobalt";
}

export default function OrdersPage() {
  const { snap, role, loading, callApi } = useTrade();
  const canApprove = canRole(role, "orders:approve");
  const canFulfill = canRole(role, "orders:fulfill");
  const canInvoice = canRole(role, "orders:invoice");
  const isRetailer = role === "retailer";
  const [note, setNote] = useState<string | null>(null);
  const [noteTone, setNoteTone] = useState<"success" | "danger">("success");

  const orders = snap?.orders ?? [];
  const heldCount = orders.filter((o) => o.status === "HOLD_REVIEW").length;
  const readyPickCount = orders.filter((o) => o.status === "CONFIRMED" || o.status === "PICKING" || o.status === "PACKED").length;
  const totalMargin = orders.reduce((acc, o) => acc + (Number.isFinite(Number(o.realizedMarginEur)) ? Number(o.realizedMarginEur) : 0), 0);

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

  type OrderRow = (typeof orders)[number];
  const columns: DataTableColumn<OrderRow>[] = [
    {
      id: "id",
      header: "Order ID",
      sortable: true,
      sortValue: (o) => o.id,
      exportValue: (o) => o.id,
      cell: (o) => (
        <div>
          <Link href={`/orders/${o.id}`} className="num fw-semibold text-decoration-none">
            {o.id}
          </Link>
          {o.invoiceNo && <div className="small text-body-secondary num">{o.invoiceNo}</div>}
        </div>
      ),
    },
    {
      id: "customer",
      header: "Shop / Customer",
      sortable: true,
      sortValue: (o) => `${o.shopName} ${o.customerName}`,
      exportValue: (o) => `${o.shopName} / ${o.customerName}`,
      cell: (o) => (
        <div>
          <div className="fw-medium">{o.shopName}</div>
          <div className="small text-body-secondary">{o.customerName}</div>
        </div>
      ),
    },
    {
      id: "total",
      header: "Total (inc VAT)",
      align: "end",
      sortable: true,
      sortValue: (o) => Number(o.totalIncVatEur),
      exportValue: (o) => o.totalIncVatEur,
      cell: (o) => <span className="fw-semibold">{formatEur(o.totalIncVatEur)}</span>,
    },
    {
      id: "margin",
      header: "Margin %",
      align: "end",
      sortable: true,
      sortValue: (o) => o.pocketMarginPct,
      exportValue: (o) => (isRetailer ? "Restricted" : `${o.pocketMarginPct}%`),
      cell: (o) => (isRetailer ? "Restricted" : `${o.pocketMarginPct.toFixed(1)}%`),
    },
    {
      id: "status",
      header: "Status",
      sortable: true,
      sortValue: (o) => o.status,
      exportValue: (o) => o.status,
      cell: (o) => <span className={statusTone(o.status)}>{o.status.replaceAll("_", " ")}</span>,
    },
    {
      id: "actions",
      header: "Next action",
      align: "end",
      cell: (o) => (
        <div className="d-inline-flex flex-wrap gap-2 justify-content-end">
          {o.status === "HOLD_REVIEW" && canApprove && (
            <button type="button" className="btn btn-outline-secondary btn-sm-table" disabled={loading} onClick={() => runTransition(o.id, "APPROVE_ORDER", "Approve")}>
              Approve
            </button>
          )}
          {o.status === "CONFIRMED" && canFulfill && (
            <button type="button" className="btn btn-outline-secondary btn-sm-table" disabled={loading} onClick={() => runTransition(o.id, "ASSIGN_WAVE", "Assign wave")}>
              Pick
            </button>
          )}
          {o.status === "PICKING" && canFulfill && (
            <button type="button" className="btn btn-outline-secondary btn-sm-table" disabled={loading} onClick={() => runTransition(o.id, "PACK_ORDER", "Pack")}>
              Pack
            </button>
          )}
          {o.status === "PACKED" && canFulfill && (
            <button type="button" className="btn btn-outline-secondary btn-sm-table" disabled={loading} onClick={() => runTransition(o.id, "SHIP_ORDER", "Ship")}>
              Ship
            </button>
          )}
          {o.status === "SHIPPED" && canInvoice && (
            <button type="button" className="btn btn-outline-secondary btn-sm-table" disabled={loading} onClick={() => runTransition(o.id, "ISSUE_INVOICE", "Invoice")}>
              Invoice
            </button>
          )}
          <Link href={`/orders/${o.id}`} className="btn btn-outline-secondary btn-sm-table">
            Open detail
          </Link>
        </div>
      ),
    },
  ];

  return (
    <ErpShell breadcrumb="Orders & Invoicing">
      <PageHeaderCard
        title="Orders and invoicing"
        description="Track every order through the pick, pack, ship, invoice, and payment state machine."
        primaryAction={
          <Link href="/store/malta-athletics" className="btn btn-primary">
            Create storefront order
          </Link>
        }
      />

      {note && (
        <div className={`alert ${noteTone === "danger" ? "alert-danger" : "alert-success"} mb-3`} role="status">
          {note}
        </div>
      )}

      <section className="row g-3 mb-3" aria-label="Order summary">
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Total orders</div>
              <div className="fs-3 fw-bold num">{orders.length}</div>
              <div className="small text-body-secondary">All shop channels</div>
            </div>
            <span className="st-kpi-icon st-tone-cobalt" aria-hidden="true"><ClipboardList size={20} /></span>
          </div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">In fulfillment</div>
              <div className="fs-3 fw-bold num">{readyPickCount}</div>
              <div className="small text-body-secondary">Pick, pack, or staging</div>
            </div>
            <span className="st-kpi-icon st-tone-teal" aria-hidden="true"><Truck size={20} /></span>
          </div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Held by guardrails</div>
              <div className="fs-3 fw-bold num">{heldCount}</div>
              <div className="small text-body-secondary">Credit or fraud holds</div>
            </div>
            <span className="st-kpi-icon st-tone-amber" aria-hidden="true"><AlertTriangle size={20} /></span>
          </div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Realized margin</div>
              <div className="fs-3 fw-bold num">{isRetailer ? "Restricted" : formatEur(totalMargin)}</div>
              <div className="small text-body-secondary">{isRetailer ? "Internal role only" : "Net of landed cost"}</div>
            </div>
            <span className="st-kpi-icon st-tone-teal" aria-hidden="true"><CheckCircle2 size={20} /></span>
          </div>
        </div>
      </section>

      <section className="card shadow-sm st-band-workspace" aria-label="Order table">
        <EnterpriseDataTable
          idPrefix="orders"
          caption="Omnichannel order lifecycle table"
          rows={orders}
          getRowId={(o) => o.id}
          columns={columns}
          searchLabel="Search orders"
          searchPlaceholder="Order ID, shop, customer, or invoice"
          searchText={(o) => `${o.id} ${o.shopName} ${o.customerName} ${o.invoiceNo ?? ""}`}
          exportFilename="sportstrade-orders.csv"
          initialSortId="id"
          initialSortDir="desc"
          filters={[
            {
              id: "status",
              label: "Status",
              options: [
                { value: "ALL", label: "All statuses" },
                { value: "HOLD_REVIEW", label: "Hold review" },
                { value: "CONFIRMED", label: "Confirmed" },
                { value: "PICKING", label: "Picking" },
                { value: "PACKED", label: "Packed" },
                { value: "SHIPPED", label: "Shipped" },
                { value: "INVOICED", label: "Invoiced" },
                { value: "PAID", label: "Paid" },
              ],
              predicate: (o, val) => o.status === val,
            },
          ]}
        />
      </section>
    </ErpShell>
  );
}
