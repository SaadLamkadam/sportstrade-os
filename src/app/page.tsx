"use client";

import { useState } from "react";
import Link from "next/link";
import { Boxes, Ship, FileCheck, ShieldCheck } from "lucide-react";
import { ErpShell } from "@/components/ErpShell";
import { useTrade } from "@/components/TradeProvider";

export default function HomePage() {
  const { snap, loading, callApi } = useTrade();
  const [friendlyNote, setFriendlyNote] = useState<string | null>(null);

  const checkLog = async () => {
    const res = await callApi("Verify activity log", "/api/v1/audit/verify");
    const v = res.verification as { valid?: boolean; length?: number } | undefined;
    if (v?.valid) {
      setFriendlyNote(`All clear! All ${v.length ?? 6} team actions are locked and untouched.`);
    } else {
      setFriendlyNote("Please check the system log. One entry may need review.");
    }
  };

  return (
    <ErpShell breadcrumb="Overview">
      <div className="card shadow-sm mb-4">
        <div className="card-body p-4">
          <div className="st-mono text-primary small fw-semibold text-uppercase mb-2">
            Malta EU Trade Hub · Synthetic Sample Data
          </div>
          <h1 className="mb-2">Malta Sports Trade Hub</h1>
          <p className="text-body-secondary mb-3">
            Welcome. Check shoes in stock. Check ships at the port. Check shop orders. All data here is safe sample data.
          </p>
          <div className="d-flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary" disabled={loading} onClick={checkLog}>
              Get Started: Check Activity Log
            </button>
            <Link href="/case-studies" className="btn btn-outline-secondary">
              Watch 90s Video Guide
            </Link>
          </div>
        </div>
      </div>

      {friendlyNote && (
        <div className="alert alert-success" role="status">
          {friendlyNote}
        </div>
      )}

      <div className="row g-3 mb-4">
        <div className="col-sm-6 col-xl-3">
          <Link href="/inventory" className="card shadow-sm h-100 text-decoration-none text-reset">
            <div className="card-body d-flex justify-content-between align-items-start gap-2">
              <div>
                <div className="small text-body-secondary mb-1">Items in Stock</div>
                <div className="fs-3 fw-semibold num">{snap?.kpis.totalOnHand ?? 1175}</div>
                <div className="small text-body-secondary">{snap?.kpis.totalAvailable ?? 886} ready to sell</div>
              </div>
              <Boxes size={20} className="text-primary flex-shrink-0" aria-hidden="true" />
            </div>
          </Link>
        </div>

        <div className="col-sm-6 col-xl-3">
          <Link href="/imports" className="card shadow-sm h-100 text-decoration-none text-reset">
            <div className="card-body d-flex justify-content-between align-items-start gap-2">
              <div>
                <div className="small text-body-secondary mb-1">Incoming Ships</div>
                <div className="fs-3 fw-semibold num">{snap?.kpis.activeContainers ?? 2}</div>
                <div className="small text-body-secondary">1 needs signed papers</div>
              </div>
              <Ship size={20} className="text-primary flex-shrink-0" aria-hidden="true" />
            </div>
          </Link>
        </div>

        <div className="col-sm-6 col-xl-3">
          <Link href="/b2b" className="card shadow-sm h-100 text-decoration-none text-reset">
            <div className="card-body d-flex justify-content-between align-items-start gap-2">
              <div>
                <div className="small text-body-secondary mb-1">Quote Waiting</div>
                <div className="fs-3 fw-semibold num">{snap?.kpis.pendingQuoteApprovals ?? 1}</div>
                <div className="small text-body-secondary">Needs manager check</div>
              </div>
              <FileCheck size={20} className="text-primary flex-shrink-0" aria-hidden="true" />
            </div>
          </Link>
        </div>

        <div className="col-sm-6 col-xl-3">
          <Link href="/governance" className="card shadow-sm h-100 text-decoration-none text-reset">
            <div className="card-body d-flex justify-content-between align-items-start gap-2">
              <div>
                <div className="small text-body-secondary mb-1">Activity Log</div>
                <div className="fs-3 fw-semibold num">{snap?.kpis.auditChainValid ? "Safe" : "Check"}</div>
                <div className="small text-body-secondary">{snap?.kpis.auditChainLength ?? 6} saved events</div>
              </div>
              <ShieldCheck size={20} className="text-primary flex-shrink-0" aria-hidden="true" />
            </div>
          </Link>
        </div>
      </div>

      {/* Bootstrap 5.3 Interactive Nav Tabs */}
      <div className="card shadow-sm mb-4">
        <div className="card-header bg-transparent pt-3 pb-0">
          <ul className="nav nav-tabs card-header-tabs" id="overviewTabs" role="tablist">
            <li className="nav-item" role="presentation">
              <button
                className="nav-link active"
                id="tasks-tab"
                data-bs-toggle="tab"
                data-bs-target="#tasks-pane"
                type="button"
                role="tab"
                aria-controls="tasks-pane"
                aria-selected="true"
              >
                Today&apos;s Quick Tasks
              </button>
            </li>
            <li className="nav-item" role="presentation">
              <button
                className="nav-link"
                id="activity-tab"
                data-bs-toggle="tab"
                data-bs-target="#activity-pane"
                type="button"
                role="tab"
                aria-controls="activity-pane"
                aria-selected="false"
              >
                Recent Team Activity
              </button>
            </li>
          </ul>
        </div>
        <div className="card-body tab-content" id="overviewTabsContent">
          <div
            className="tab-pane fade show active"
            id="tasks-pane"
            role="tabpanel"
            aria-labelledby="tasks-tab"
            tabIndex={0}
          >
            <h2 className="h5 mb-1">Today&apos;s Quick Tasks</h2>
            <p className="text-body-secondary small mb-3">
              Start here if it is your first day. Click any link to open the task.
            </p>
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <caption className="visually-hidden">Tasks waiting for a quick check</caption>
                <thead>
                  <tr>
                    <th scope="col">Task</th>
                    <th scope="col">Status</th>
                    <th scope="col">Open</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Sign papers for ship from Xiamen</td>
                    <td><span className="vx-status-warn">Waiting</span></td>
                    <td><Link href="/imports" className="text-decoration-none fw-medium">Open Ships</Link></td>
                  </tr>
                  <tr>
                    <td>Review overdue bill for Catania Padel</td>
                    <td><span className="vx-status-err">Paused</span></td>
                    <td><Link href="/b2b" className="text-decoration-none fw-medium">Open Shops</Link></td>
                  </tr>
                  <tr>
                    <td>Approve discount for Sliema Pro Sports</td>
                    <td><span className="vx-status-warn">Needs OK</span></td>
                    <td><Link href="/b2b" className="text-decoration-none fw-medium">Review</Link></td>
                  </tr>
                  <tr>
                    <td>Move fast-selling footballs closer to desk</td>
                    <td><span className="vx-status-ok">Tip Ready</span></td>
                    <td><Link href="/wms" className="text-decoration-none fw-medium">Open Picks</Link></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div
            className="tab-pane fade"
            id="activity-pane"
            role="tabpanel"
            aria-labelledby="activity-tab"
            tabIndex={0}
          >
            <h2 className="h5 mb-1">Recent Team Activity</h2>
            <p className="text-body-secondary small mb-3">
              Every action is saved with who did it and when.
            </p>
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <caption className="visually-hidden">Latest saved team actions</caption>
                <thead>
                  <tr>
                    <th scope="col">Who</th>
                    <th scope="col">What Happened</th>
                    <th scope="col">Item</th>
                  </tr>
                </thead>
                <tbody>
                  {(snap?.auditRecent ?? []).slice(0, 5).map((a) => (
                    <tr key={a.seq}>
                      <td className="fw-medium">{a.actorRole}</td>
                      <td>{a.action.replaceAll("_", " ").toLowerCase()}</td>
                      <td className="num small">{a.entityId}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* Bootstrap 5.3 Accordion */}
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
              Is this real company or customer data?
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
              Yes. Every screen uses plain words, clear checklists, and helpful messages before any mistake happens.
            </div>
          </div>
        </div>
      </div>
    </ErpShell>
  );
}
