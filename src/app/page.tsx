"use client";

import { useState } from "react";
import Link from "next/link";
import { Boxes, Ship, FileCheck, ShieldCheck } from "lucide-react";
import { ErpShell } from "@/components/ErpShell";
import { useTrade } from "@/components/TradeProvider";
import { DataGridToolbar, exportRowsToCsv } from "@/components/CrudTableControls";

interface QueueTask {
  id: string;
  task: string;
  area: string;
  status: "Waiting" | "Paused" | "Needs OK" | "Tip Ready" | "Done";
  href: string;
  linkLabel: string;
}

const INITIAL_TASKS: QueueTask[] = [
  { id: "T-01", task: "Sign papers for ship from Xiamen", area: "Imports", status: "Waiting", href: "/imports", linkLabel: "Open Ships" },
  { id: "T-02", task: "Review overdue bill for Catania Padel", area: "Wholesale", status: "Paused", href: "/b2b", linkLabel: "Open Shops" },
  { id: "T-03", task: "Approve discount for Sliema Pro Sports", area: "Wholesale", status: "Needs OK", href: "/b2b", linkLabel: "Review" },
  { id: "T-04", task: "Move fast-selling footballs closer to desk", area: "Warehouse", status: "Tip Ready", href: "/wms", linkLabel: "Open Picks" },
];

function tagClass(status: QueueTask["status"]) {
  if (status === "Done" || status === "Tip Ready") return "st-status st-tone-teal";
  if (status === "Paused" || status === "Waiting" || status === "Needs OK") return "st-status st-tone-amber";
  return "st-status st-tone-neutral";
}

export default function HomePage() {
  const { snap, loading, callApi } = useTrade();
  const [friendlyNote, setFriendlyNote] = useState<string | null>(null);
  const [tasks, setTasks] = useState<QueueTask[]>(INITIAL_TASKS);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const checkLog = async () => {
    const res = await callApi("Verify activity log", "/api/v1/audit/verify");
    const v = res.verification as { valid?: boolean; length?: number } | undefined;
    if (v?.valid) {
      setFriendlyNote(`All clear! All ${v.length ?? 6} team actions are locked and untouched.`);
    } else {
      setFriendlyNote("Please check the system log. One entry may need review.");
    }
  };

  const toggleDone = (id: string) => {
    setTasks((prev) =>
      prev.map((t) =>
        t.id === id ? { ...t, status: t.status === "Done" ? "Waiting" : "Done" } : t,
      ),
    );
  };

  const q = search.trim().toLowerCase();
  const filteredTasks = tasks.filter((t) => {
    const matchText = !q || `${t.id} ${t.task} ${t.area} ${t.status}`.toLowerCase().includes(q);
    const matchStatus = statusFilter === "ALL" || t.status === statusFilter;
    return matchText && matchStatus;
  });

  return (
    <ErpShell breadcrumb="Overview">
      {/* Zone 1: Compact asymmetric header */}
      <section className="card shadow-sm mb-3 st-band-compact" aria-label="Workspace overview">
        <div className="row g-3 align-items-center">
          <div className="col-lg-8">
            <h1 className="mb-1">Malta Sports Trade Hub</h1>
            <p className="text-body-secondary mb-0">
              Track ships, check stock by size, and review shop quotes using safe sample data.
            </p>
          </div>
          <div className="col-lg-4 d-flex flex-wrap gap-2 justify-content-lg-end">
            <button type="button" className="btn btn-primary" disabled={loading} onClick={checkLog}>
              Get Started: Check Activity Log
            </button>
            <Link href="/case-studies" className="btn btn-outline-secondary">
              Watch 90s Video Guide
            </Link>
          </div>
        </div>
      </section>

      {friendlyNote && (
        <div className="alert alert-success mb-3" role="status">
          {friendlyNote}
        </div>
      )}

      {/* Zone 2: 4-column multi-hue KPI row */}
      <section className="row g-3 mb-3" aria-label="Key metrics">
        <div className="col-sm-6 col-xl-3">
          <Link href="/inventory" className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Items in Stock</div>
              <div className="fs-3 fw-bold num">{snap?.kpis.totalOnHand ?? 1175}</div>
              <div className="small text-body-secondary">{snap?.kpis.totalAvailable ?? 886} ready to sell</div>
            </div>
            <span className="st-kpi-icon st-tone-cobalt" aria-hidden="true">
              <Boxes size={20} />
            </span>
          </Link>
        </div>

        <div className="col-sm-6 col-xl-3">
          <Link href="/imports" className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Incoming Ships</div>
              <div className="fs-3 fw-bold num">{snap?.kpis.activeContainers ?? 2}</div>
              <div className="small text-body-secondary">1 needs signed papers</div>
            </div>
            <span className="st-kpi-icon st-tone-teal" aria-hidden="true">
              <Ship size={20} />
            </span>
          </Link>
        </div>

        <div className="col-sm-6 col-xl-3">
          <Link href="/b2b" className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Quotes Waiting</div>
              <div className="fs-3 fw-bold num">{snap?.kpis.pendingQuoteApprovals ?? 1}</div>
              <div className="small text-body-secondary">Needs manager check</div>
            </div>
            <span className="st-kpi-icon st-tone-amber" aria-hidden="true">
              <FileCheck size={20} />
            </span>
          </Link>
        </div>

        <div className="col-sm-6 col-xl-3">
          <Link href="/governance" className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Activity Log</div>
              <div className="fs-3 fw-bold num">{snap?.kpis.auditChainValid ? "Safe" : "Check"}</div>
              <div className="small text-body-secondary">{snap?.kpis.auditChainLength ?? 6} saved events</div>
            </div>
            <span className="st-kpi-icon st-tone-teal" aria-hidden="true">
              <ShieldCheck size={20} />
            </span>
          </Link>
        </div>
      </section>

      {/* Zone 3: Asymmetric 8 / 4 workspace */}
      <section className="row g-3" aria-label="Daily operations">
        <div className="col-lg-8">
          <div className="card shadow-sm st-band-workspace h-100">
            <h2 className="mb-1">Today&apos;s Operations Queue</h2>
            <p className="small text-body-secondary mb-3">
              Filter tasks by status, mark them done, or jump straight to the matching screen.
            </p>

            <DataGridToolbar
              searchId="home-task-search"
              searchLabel="Search tasks"
              searchValue={search}
              onSearchChange={setSearch}
              searchPlaceholder="Try Xiamen or Padel"
              filters={[
                {
                  id: "home-task-status",
                  label: "Status",
                  value: statusFilter,
                  onChange: setStatusFilter,
                  options: [
                    { value: "ALL", label: "All statuses" },
                    { value: "Waiting", label: "Waiting" },
                    { value: "Needs OK", label: "Needs OK" },
                    { value: "Paused", label: "Paused" },
                    { value: "Tip Ready", label: "Tip Ready" },
                    { value: "Done", label: "Done" },
                  ],
                },
              ]}
              totalShowing={filteredTasks.length}
              totalAll={tasks.length}
              onExportCsv={() =>
                exportRowsToCsv(
                  "sportstrade-tasks.csv",
                  ["ID", "Task", "Area", "Status"],
                  filteredTasks.map((t) => [t.id, t.task, t.area, t.status]),
                )
              }
            />

            <div className="table-responsive border rounded">
              <table className="table table-hover align-middle mb-0">
                <caption className="visually-hidden">Daily tasks waiting for review</caption>
                <thead>
                  <tr>
                    <th scope="col">Task</th>
                    <th scope="col">Area</th>
                    <th scope="col">Status</th>
                    <th scope="col" className="text-end">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTasks.map((t) => (
                    <tr key={t.id}>
                      <td className={t.status === "Done" ? "text-decoration-line-through text-body-secondary" : "fw-medium"}>
                        {t.task}
                      </td>
                      <td>{t.area}</td>
                      <td><span className={tagClass(t.status)}>{t.status}</span></td>
                      <td className="text-end">
                        <div className="d-inline-flex gap-2">
                          <button
                            type="button"
                            className="btn btn-outline-secondary btn-sm-table"
                            onClick={() => toggleDone(t.id)}
                          >
                            {t.status === "Done" ? "Reopen" : "Mark Done"}
                          </button>
                          <Link href={t.href} className="btn btn-outline-secondary btn-sm-table">
                            {t.linkLabel}
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredTasks.length === 0 && (
                    <tr>
                      <td colSpan={4} className="text-center text-body-secondary py-4">
                        No tasks match this filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="col-lg-4 d-flex flex-column gap-3">
          <div className="card shadow-sm st-band-workspace">
            <h2 className="mb-1">Recent Team Activity</h2>
            <p className="small text-body-secondary mb-3">Latest actions saved to the audit log.</p>
            <div className="table-responsive border rounded" tabIndex={0}>
              <table className="table table-hover align-middle mb-0">
                <caption className="visually-hidden">Latest saved team actions</caption>
                <thead>
                  <tr>
                    <th scope="col">Who</th>
                    <th scope="col">Action</th>
                    <th scope="col">Item</th>
                  </tr>
                </thead>
                <tbody>
                  {(snap?.auditRecent ?? []).slice(0, 5).map((a) => (
                    <tr key={a.seq}>
                      <td><span className="st-status st-tone-cobalt">{a.actorRole}</span></td>
                      <td>{a.action.replaceAll("_", " ").toLowerCase()}</td>
                      <td className="num small">{a.entityId}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="accordion" id="homeFaqAccordion">
            <div className="accordion-item">
              <h2 className="accordion-header">
                <button
                  className="accordion-button collapsed"
                  type="button"
                  data-bs-toggle="collapse"
                  data-bs-target="#faqOne"
                  aria-expanded="false"
                  aria-controls="faqOne"
                >
                  Is this real customer data?
                </button>
              </h2>
              <div id="faqOne" className="accordion-collapse collapse" data-bs-parent="#homeFaqAccordion">
                <div className="accordion-body">
                  No. All shops, ships, shoes, and numbers are safe sample data made for this demo.
                </div>
              </div>
            </div>
            <div className="accordion-item">
              <h2 className="accordion-header">
                <button
                  className="accordion-button collapsed"
                  type="button"
                  data-bs-toggle="collapse"
                  data-bs-target="#faqTwo"
                  aria-expanded="false"
                  aria-controls="faqTwo"
                >
                  Can a new intern use this on day one?
                </button>
              </h2>
              <div id="faqTwo" className="accordion-collapse collapse" data-bs-parent="#homeFaqAccordion">
                <div className="accordion-body">
                  Yes. Every screen uses plain words, search, filters, and helpful alerts before any mistake happens.
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </ErpShell>
  );
}
