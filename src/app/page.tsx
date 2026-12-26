"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Boxes, FileCheck, RotateCcw, ShieldCheck, Ship } from "lucide-react";
import { ErpShell } from "@/components/ErpShell";
import { useTrade } from "@/components/TradeProvider";
import { EnterpriseDataTable, type DataTableColumn } from "@/components/EnterpriseDataTable";
import { PageHeaderCard } from "@/components/FormControls";
import { OnboardingChecklist } from "@/components/OnboardingChecklist";

interface LiveTask {
  id: string;
  task: string;
  area: "Imports" | "Wholesale" | "Orders" | "Warehouse";
  status: string;
  tone: "amber" | "cobalt" | "teal";
  href: string;
  linkLabel: string;
}

export default function HomePage() {
  const { snap, role, loading, callApi, refresh } = useTrade();
  const [friendlyNote, setFriendlyNote] = useState<string | null>(null);
  const [noteTone, setNoteTone] = useState<"success" | "danger">("success");

  const checkLog = async () => {
    const res = await callApi("Verify audit chain", "/api/v1/audit/verify");
    const v = res.verification as { valid?: boolean; length?: number } | undefined;
    if (v?.valid) {
      setNoteTone("success");
      setFriendlyNote(`All clear. All ${v.length ?? 0} team actions are hash-chained and verified.`);
    } else {
      setNoteTone("danger");
      setFriendlyNote("Audit chain check returned a warning. Inspect Order Safety & Log.");
    }
  };

  const resetSandbox = async () => {
    const res = await callApi("Reset demo sandbox", "/api/v1/state/reset", { method: "POST" });
    if (res.ok) {
      setNoteTone("success");
      setFriendlyNote("Demo sandbox reset to clean seed state.");
      await refresh();
    }
  };

  const liveTasks = useMemo<LiveTask[]>(() => {
    if (!snap) return [];
    const items: LiveTask[] = [];

    for (const c of snap.containers) {
      if (!c.customsCleared) {
        const pendingDocs = c.documents.filter((d) => !d.verified).length;
        items.push({
          id: `CNT-${c.containerNo}`,
          task: `Clear customs for ${c.containerNo} (${pendingDocs} doc${pendingDocs === 1 ? "" : "s"} pending)`,
          area: "Imports",
          status: pendingDocs > 0 ? "Docs pending" : "Ready to clear",
          tone: pendingDocs > 0 ? "amber" : "cobalt",
          href: "/imports",
          linkLabel: "Open ships",
        });
      }
    }

    for (const q of snap.quotes) {
      if (q.status === "PENDING_APPROVAL") {
        items.push({
          id: `QT-${q.id}`,
          task: `Approve discount quote ${q.id} (${q.accountCode})`,
          area: "Wholesale",
          status: "Needs OK",
          tone: "amber",
          href: "/b2b",
          linkLabel: "Review quote",
        });
      }
    }

    for (const r of snap.retailers) {
      if (r.exposure.onHold) {
        items.push({
          id: `AR-${r.accountCode}`,
          task: `Resolve overdue balance for ${r.name} (EUR ${r.exposure.overdue60dPlusEur})`,
          area: "Wholesale",
          status: "Credit hold",
          tone: "amber",
          href: "/b2b",
          linkLabel: "Record payment",
        });
      }
    }

    for (const o of snap.orders) {
      if (o.status === "HOLD_REVIEW" || o.status === "CONFIRMED" || o.status === "PICKING" || o.status === "PACKED") {
        items.push({
          id: `ORD-${o.id}`,
          task: `Advance order ${o.id} for ${o.customerName}`,
          area: "Orders",
          status: o.status.replaceAll("_", " "),
          tone: o.status === "HOLD_REVIEW" ? "amber" : "cobalt",
          href: `/orders/${o.id}`,
          linkLabel: "Open order",
        });
      }
    }

    for (const rma of snap.rmas ?? []) {
      if (rma.status !== "GRADED_CLOSED") {
        items.push({
          id: `RMA-${rma.id}`,
          task: `Grade return ${rma.id} (${rma.sku}, qty ${rma.quantity})`,
          area: "Warehouse",
          status: "Awaiting grade",
          tone: "amber",
          href: "/wms",
          linkLabel: "Open returns",
        });
      }
    }

    for (const sl of snap.slotting) {
      if (sl.misSlotted) {
        items.push({
          id: `SLOT-${sl.sku}-${sl.size}`,
          task: `Re-slot ${sl.sku} (${sl.size}) from Zone ${sl.currentZone} to Zone ${sl.recommendedZone}`,
          area: "Warehouse",
          status: "Tip ready",
          tone: "teal",
          href: "/wms",
          linkLabel: "Open slotting",
        });
      }
    }

    return items;
  }, [snap]);

  const taskColumns: DataTableColumn<LiveTask>[] = [
    {
      id: "task",
      header: "Live action item",
      sortable: true,
      sortValue: (t) => t.task,
      exportValue: (t) => t.task,
      cell: (t) => <span className="fw-medium">{t.task}</span>,
    },
    {
      id: "area",
      header: "Area",
      sortable: true,
      sortValue: (t) => t.area,
      exportValue: (t) => t.area,
      cell: (t) => t.area,
    },
    {
      id: "status",
      header: "Status",
      sortable: true,
      sortValue: (t) => t.status,
      exportValue: (t) => t.status,
      cell: (t) => <span className={`st-status st-tone-${t.tone}`}>{t.status}</span>,
    },
    {
      id: "actions",
      header: "Action",
      align: "end",
      cell: (t) => (
        <Link href={t.href} className="btn btn-outline-secondary btn-sm-table">
          {t.linkLabel}
        </Link>
      ),
    },
  ];

  return (
    <ErpShell breadcrumb="Overview">
      <PageHeaderCard
        title="Malta sports trade hub"
        description={`Live operations queue derived from server state (viewing as ${role} role).`}
        primaryAction={
          <button type="button" className="btn btn-primary" disabled={loading} onClick={checkLog}>
            Verify audit chain
          </button>
        }
        secondaryActions={
          <>
            <button type="button" className="btn btn-outline-secondary" disabled={loading} onClick={resetSandbox}>
              <RotateCcw size={15} aria-hidden="true" />
              <span>Reset sandbox</span>
            </button>
            <Link href="/case-studies" className="btn btn-outline-secondary">
              View tour video
            </Link>
          </>
        }
      />

      <OnboardingChecklist />

      {friendlyNote && (
        <div className={`alert ${noteTone === "danger" ? "alert-danger" : "alert-success"} mb-3`} role="status">
          {friendlyNote}
        </div>
      )}

      <section className="row g-3 mb-3" aria-label="Key metrics">
        <div className="col-sm-6 col-xl-3">
          <Link href="/inventory" className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Items in stock</div>
              <div className="fs-3 fw-bold num">{snap?.kpis.totalOnHand ?? 1840}</div>
              <div className="small text-body-secondary">{snap?.kpis.totalAvailable ?? 1479} ready to sell</div>
            </div>
            <span className="st-kpi-icon st-tone-cobalt" aria-hidden="true"><Boxes size={20} /></span>
          </Link>
        </div>

        <div className="col-sm-6 col-xl-3">
          <Link href="/imports" className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Incoming ships</div>
              <div className="fs-3 fw-bold num">{snap?.kpis.activeContainers ?? 2}</div>
              <div className="small text-body-secondary">
                {(snap?.containers ?? []).filter((c) => !c.customsCleared).length} waiting clearance
              </div>
            </div>
            <span className="st-kpi-icon st-tone-teal" aria-hidden="true"><Ship size={20} /></span>
          </Link>
        </div>

        <div className="col-sm-6 col-xl-3">
          <Link href="/b2b" className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Quotes waiting</div>
              <div className="fs-3 fw-bold num">{snap?.kpis.pendingQuoteApprovals ?? 1}</div>
              <div className="small text-body-secondary">
                {snap?.kpis.openCreditHolds ?? 1} credit hold(s)
              </div>
            </div>
            <span className="st-kpi-icon st-tone-amber" aria-hidden="true"><FileCheck size={20} /></span>
          </Link>
        </div>

        <div className="col-sm-6 col-xl-3">
          <Link href="/governance" className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Audit chain</div>
              <div className="fs-3 fw-bold num">{snap?.kpis.auditChainValid ? "Valid" : "Check"}</div>
              <div className="small text-body-secondary">{snap?.kpis.auditChainLength ?? 0} locked events</div>
            </div>
            <span className="st-kpi-icon st-tone-teal" aria-hidden="true"><ShieldCheck size={20} /></span>
          </Link>
        </div>
      </section>

      <section className="row g-3" aria-label="Daily operations">
        <div className="col-lg-8">
          <div className="card shadow-sm st-band-workspace h-100">
            <h2 className="mb-1">Live operations queue</h2>
            <p className="small text-body-secondary mb-3">
              Computed live from containers, quotes, credit holds, orders, RMAs, and slotting tips.
            </p>
            <EnterpriseDataTable
              idPrefix="home-tasks"
              caption="Live derived daily operations queue"
              rows={liveTasks}
              getRowId={(t) => t.id}
              columns={taskColumns}
              searchLabel="Search queue"
              searchPlaceholder="Container, quote, order, or SKU"
              searchText={(t) => `${t.id} ${t.task} ${t.area} ${t.status}`}
              exportFilename="sportstrade-live-queue.csv"
              initialPageSize={5}
              selectable={false}
              savedViews={[
                { id: "imports", label: "Imports", filters: { area: "Imports" } },
                { id: "wholesale", label: "Wholesale", filters: { area: "Wholesale" } },
                { id: "orders", label: "Orders", filters: { area: "Orders" } },
                { id: "warehouse", label: "Warehouse", filters: { area: "Warehouse" } },
              ]}
              filters={[
                {
                  id: "area",
                  label: "Area",
                  options: [
                    { value: "ALL", label: "All areas" },
                    { value: "Imports", label: "Imports" },
                    { value: "Wholesale", label: "Wholesale" },
                    { value: "Orders", label: "Orders" },
                    { value: "Warehouse", label: "Warehouse" },
                  ],
                  predicate: (t, val) => t.area === val,
                },
              ]}
            />
          </div>
        </div>

        <div className="col-lg-4 d-flex flex-column gap-3">
          <div className="card shadow-sm st-band-workspace h-100">
            <h2 className="mb-1">Recent team activity</h2>
            <p className="small text-body-secondary mb-3">Latest actions saved to the SHA-256 audit log.</p>
            <div className="table-responsive border rounded" tabIndex={0}>
              <table className="table table-hover align-middle mb-0">
                <caption className="visually-hidden">Latest saved team actions</caption>
                <thead>
                  <tr>
                    <th scope="col">Role</th>
                    <th scope="col">Action</th>
                    <th scope="col">Item</th>
                  </tr>
                </thead>
                <tbody>
                  {(snap?.auditRecent ?? []).slice(0, 6).map((a) => (
                    <tr key={a.seq}>
                      <td><span className="st-status st-tone-cobalt">{a.actorRole}</span></td>
                      <td className="small">{a.action.replaceAll("_", " ").toLowerCase()}</td>
                      <td className="num small">{a.entityId}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-3">
              <Link href="/governance" className="btn btn-outline-secondary w-100">
                View full audit chain
              </Link>
            </div>
          </div>
        </div>
      </section>
    </ErpShell>
  );
}
