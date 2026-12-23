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
      <div className="vx-page-intro">
        <h1>Malta Sports Trade Hub</h1>
          <p>
            Welcome. Check shoes in stock. Check ships at the port. Check shop orders. All data here is safe sample data.
          </p>
        <div className="vx-actions">
          <button type="button" className="vx-btn vx-btn-primary" disabled={loading} onClick={checkLog}>
            Get Started: Check Activity Log
          </button>
          <Link href="/case-studies" className="vx-btn">
            Watch 90s Video Guide
          </Link>
        </div>
      </div>

      {friendlyNote && (
        <div className="vx-notice" role="status">
          {friendlyNote}
        </div>
      )}

      <div className="vx-kpi-grid">
        <Link href="/inventory" className="vx-kpi-card">
          <div>
            <div className="vx-kpi-val">{snap?.kpis.totalOnHand ?? 1175}</div>
            <div className="vx-kpi-label">Items in Stock</div>
            <div className="vx-kpi-sub">{snap?.kpis.totalAvailable ?? 886} ready to sell</div>
          </div>
          <span className="vx-icon-box" aria-hidden="true">
            <Boxes size={20} />
          </span>
        </Link>

        <Link href="/imports" className="vx-kpi-card">
          <div>
            <div className="vx-kpi-val">{snap?.kpis.activeContainers ?? 2}</div>
            <div className="vx-kpi-label">Incoming Ships</div>
            <div className="vx-kpi-sub">1 needs signed papers</div>
          </div>
          <span className="vx-icon-box vx-icon-teal" aria-hidden="true">
            <Ship size={20} />
          </span>
        </Link>

        <Link href="/b2b" className="vx-kpi-card">
          <div>
            <div className="vx-kpi-val">{snap?.kpis.pendingQuoteApprovals ?? 1}</div>
            <div className="vx-kpi-label">Quote Waiting</div>
            <div className="vx-kpi-sub">Needs manager check</div>
          </div>
          <span className="vx-icon-box" aria-hidden="true">
            <FileCheck size={20} />
          </span>
        </Link>

        <Link href="/governance" className="vx-kpi-card">
          <div>
            <div className="vx-kpi-val">{snap?.kpis.auditChainValid ? "Safe" : "Check"}</div>
            <div className="vx-kpi-label">Activity Log</div>
            <div className="vx-kpi-sub">{snap?.kpis.auditChainLength ?? 6} saved events</div>
          </div>
          <span className="vx-icon-box vx-icon-teal" aria-hidden="true">
            <ShieldCheck size={20} />
          </span>
        </Link>
      </div>

      <div className="vx-two-col">
        <section className="vx-card" aria-labelledby="tasks-title">
          <h2 id="tasks-title">Today&apos;s Quick Tasks</h2>
          <p>Start here if it is your first day. Click any link to open the task.</p>
          <div className="table-wrap">
            <table className="vx-table">
              <caption>Tasks waiting for a quick check</caption>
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
                  <td><span className="vx-status vx-status-warn">Waiting</span></td>
                  <td><Link href="/imports" className="vx-link">Open Ships</Link></td>
                </tr>
                <tr>
                  <td>Review overdue bill for Catania Padel</td>
                  <td><span className="vx-status vx-status-bad">Paused</span></td>
                  <td><Link href="/b2b" className="vx-link">Open Shops</Link></td>
                </tr>
                <tr>
                  <td>Approve discount for Sliema Pro Sports</td>
                  <td><span className="vx-status vx-status-warn">Needs OK</span></td>
                  <td><Link href="/b2b" className="vx-link">Review</Link></td>
                </tr>
                <tr>
                  <td>Move fast-selling footballs closer to desk</td>
                  <td><span className="vx-status vx-status-ok">Tip Ready</span></td>
                  <td><Link href="/wms" className="vx-link">Open Picks</Link></td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="vx-card" aria-labelledby="activity-title">
          <h2 id="activity-title">Recent Team Activity</h2>
          <p>Every action is saved with who did it and when.</p>
          <div className="table-wrap">
            <table className="vx-table">
              <caption>Latest saved team actions</caption>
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
                    <td><span className="vx-status">{a.actorRole}</span></td>
                    <td>{a.action.replaceAll("_", " ").toLowerCase()}</td>
                    <td className="mono" style={{ fontSize: "0.8rem" }}>{a.entityId}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <details>
        <summary>Is this real company or customer data?</summary>
        <p>No. All shops, ships, shoes, and numbers are safe sample data made for this demo.</p>
      </details>
      <details>
        <summary>Can a new intern use this on day one?</summary>
        <p>Yes. Every screen uses plain words, clear checklists, and helpful messages before any mistake happens.</p>
      </details>
    </ErpShell>
  );
}
