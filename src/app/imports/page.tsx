"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, Coins, Plus, Ship } from "lucide-react";
import { ErpShell } from "@/components/ErpShell";
import { useTrade } from "@/components/TradeProvider";
import { CrudModal, DataGridToolbar, exportRowsToCsv } from "@/components/CrudTableControls";
import { canRole } from "@/lib/auth/rbac";
import { calculateLandedCost, type LandedCostResult } from "@/lib/domain/landedCost";

const DEFAULT_COST_RESULT: LandedCostResult = calculateLandedCost({
  scenario: "BASE_EUR_USD_108",
  oceanFreightEur: "3850.00",
  marineInsuranceRate: "0.0065",
  maltaPortThcEur: "640.00",
  localHaulageHalFarEur: "420.00",
  lines: [
    { sku: "RUN-CARB-01", hsCode: "6404.11.00", quantity: 400, unitFobUsd: "42.00", cbmPerUnit: 0.011, hasFtaCertificate: false },
    { sku: "PAD-PRO-09", hsCode: "9506.51.00", quantity: 220, unitFobUsd: "54.00", cbmPerUnit: 0.015, hasFtaCertificate: false },
    { sku: "FBL-MTC-05", hsCode: "9506.62.00", quantity: 600, unitFobUsd: "9.80", cbmPerUnit: 0.009, hasFtaCertificate: false },
  ],
});

export default function ImportsPage() {
  const { snap, role, loading, callApi } = useTrade();
  const canManageContainers = canRole(role, "containers:clear");
  const [fxScenario, setFxScenario] = useState<"BASE_EUR_USD_108" | "USD_SPIKE_100" | "EUR_STRONG_115">("BASE_EUR_USD_108");
  const [ftaOn, setFtaOn] = useState(false);
  const [calcResult, setCalcResult] = useState<LandedCostResult>(DEFAULT_COST_RESULT);
  const calcLines = calcResult.lines;
  const calcTotal = calcResult.totalLandedExVatEur;
  const [note, setNote] = useState<string | null>(null);
  const [noteTone, setNoteTone] = useState<"success" | "warning" | "danger">("success");
  const [shipSearch, setShipSearch] = useState("");
  const [shipFilter, setShipFilter] = useState("ALL");
  const [supSearch, setSupSearch] = useState("");
  const [supTier, setSupTier] = useState("ALL");
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ mode: "create" as "create" | "edit", containerNo: "", vessel: "Med Feeder Solis", originPort: "PTLEI (Leixoes)", dwellHours: 18, verifyAllDocs: false });

  const containers = snap?.containers ?? [];
  const clearedCount = containers.filter((c) => c.customsCleared).length;
  const highRiskCount = containers.filter((c) => c.risk.band === "HIGH").length;

  const filteredShips = containers.filter((c) => {
    const q = shipSearch.trim().toLowerCase();
    const matchQ = !q || `${c.containerNo} ${c.vessel} ${c.originPort}`.toLowerCase().includes(q);
    const matchS =
      shipFilter === "ALL" ||
      (shipFilter === "CLEARED" && c.customsCleared) ||
      (shipFilter === "WAITING" && !c.customsCleared) ||
      (shipFilter === "HIGH" && c.risk.band === "HIGH");
    return matchQ && matchS;
  });

  const suppliers = snap?.suppliers ?? [];
  const filteredSups = suppliers.filter((s) => {
    const q = supSearch.trim().toLowerCase();
    const matchQ = !q || `${s.name} ${s.country} ${s.code}`.toLowerCase().includes(q);
    const matchT = supTier === "ALL" || s.tier === supTier;
    return matchQ && matchT;
  });

  const runLandedCost = async () => {
    const res = await callApi("Calculate item import costs", "/api/v1/landed-cost/calculate", {
      method: "POST",
      body: { scenario: fxScenario, hasFtaCertificate: ftaOn },
    });
    const result = res.result as LandedCostResult | undefined;
    if (!res.ok || !result) {
      setNoteTone("danger");
      setNote(String(res.detail ?? "Unable to calculate landed cost."));
      return;
    }
    setCalcResult(result);
    setNoteTone("success");
    setNote(`Updated! Total ship cost is EUR ${result.totalLandedExVatEur} before Malta VAT (reconciled to EUR 0.00).`);
  };

  const tryRelease = async (containerNo: string, verifyMissingDocs: boolean) => {
    const res = await callApi("Release container", "/api/v1/containers/clearance", {
      method: "POST",
      body: { containerNo, verifyMissingDocs },
    });
    if (res.code === "ST-2001") {
      setNoteTone("warning");
      setNote("Paused: Some papers are not signed yet. Click Complete Papers & Release when ready.");
    } else if (!res.ok) {
      setNoteTone(res.code === "ST-1013" ? "warning" : "danger");
      setNote(String(res.detail ?? "Clearance blocked."));
    } else if (res.cleared) {
      setNoteTone("success");
      setNote(`Done! Container ${containerNo} passed customs and is cleared for Hal Far warehouse.`);
    }
  };

  const saveContainer = async (e: React.FormEvent) => {
    e.preventDefault();
    const method = form.mode === "create" ? "POST" : "PATCH";
    const res = await callApi(form.mode === "create" ? "Add container" : "Update container", "/api/v1/records", {
      method,
      body: {
        entity: "containers",
        data: {
          containerNo: form.containerNo,
          vessel: form.vessel,
          originPort: form.originPort,
          dwellHours: Number(form.dwellHours),
          verifyAllDocs: form.verifyAllDocs,
        },
      },
    });
    if (!res.ok) {
      setNoteTone(res.code === "ST-1013" ? "warning" : "danger");
      setNote(String(res.detail ?? "Could not save container."));
      return;
    }
    setNoteTone("success");
    setNote(`Saved container ${form.containerNo}.`);
    setModalOpen(false);
  };

  const deleteShip = async (containerNo: string) => {
    const res = await callApi("Delete container", "/api/v1/records", {
      method: "DELETE",
      body: { entity: "containers", data: { containerNo } },
    });
    if (!res.ok) {
      setNoteTone(res.code === "ST-1013" ? "warning" : "danger");
      setNote(String(res.detail ?? "Could not remove container."));
      return;
    }
    setNoteTone("success");
    setNote(`Removed container ${containerNo}.`);
  };

  return (
    <ErpShell breadcrumb="Incoming Ships">
      <section className="card shadow-sm mb-3 st-band-compact" aria-label="Ships header">
        <div className="row g-3 align-items-center">
          <div className="col-lg-6">
            <h1 className="mb-1">Incoming Ships &amp; Costs</h1>
            <p className="text-body-secondary mb-0">
              Manage containers arriving at Malta Freeport, customs papers, and true landed costs.
            </p>
          </div>
          <div className="col-lg-6 d-flex flex-wrap gap-2 justify-content-lg-end">
            {canManageContainers ? (
              <>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={loading}
                  onClick={() => {
                    setForm({ mode: "create", containerNo: "", vessel: "Med Feeder Solis", originPort: "PTLEI (Leixoes)", dwellHours: 16, verifyAllDocs: false });
                    setModalOpen(true);
                  }}
                >
                  <Plus size={16} aria-hidden="true" />
                  <span>Add Container</span>
                </button>
                <button type="button" className="btn btn-outline-secondary" disabled={loading} onClick={() => tryRelease("MSCU8492014 [SYNTH]", false)}>
                  Check Missing Papers
                </button>
                <button type="button" className="btn btn-outline-secondary" disabled={loading} onClick={() => tryRelease("MSCU8492014 [SYNTH]", true)}>
                  Complete Papers &amp; Release
                </button>
              </>
            ) : (
              <span className="st-status st-tone-neutral align-self-center">
                Read-Only Shipments View ({role} role)
              </span>
            )}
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

      <section className="row g-3 mb-3" aria-label="Import summary">
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Active Ships</div>
              <div className="fs-3 fw-bold num">{containers.length}</div>
              <div className="small text-body-secondary">Inbound to Malta</div>
            </div>
            <span className="st-kpi-icon st-tone-cobalt" aria-hidden="true"><Ship size={20} /></span>
          </div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Customs Cleared</div>
              <div className="fs-3 fw-bold num">{clearedCount}</div>
              <div className="small text-body-secondary">Ready for Hal Far</div>
            </div>
            <span className="st-kpi-icon st-tone-teal" aria-hidden="true"><CheckCircle2 size={20} /></span>
          </div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">High Delay Risk</div>
              <div className="fs-3 fw-bold num">{highRiskCount}</div>
              <div className="small text-body-secondary">Needs follow-up</div>
            </div>
            <span className="st-kpi-icon st-tone-amber" aria-hidden="true"><AlertTriangle size={20} /></span>
          </div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Est. Ship Cost</div>
              <div className="fs-3 fw-bold num">EUR {calcTotal}</div>
              <div className="small text-body-secondary">Before Malta VAT</div>
            </div>
            <span className="st-kpi-icon st-tone-cobalt" aria-hidden="true"><Coins size={20} /></span>
          </div>
        </div>
      </section>

      <section className="card shadow-sm" aria-label="Import workspace">
        <div className="card-header bg-body-tertiary pt-2 pb-0 px-3">
          <ul className="nav nav-tabs card-header-tabs" role="tablist">
            <li className="nav-item" role="presentation">
              <button className="nav-link active" id="ships-tab" data-bs-toggle="tab" data-bs-target="#ships-pane" type="button" role="tab" aria-controls="ships-pane" aria-selected="true">
                Containers &amp; Customs
              </button>
            </li>
            <li className="nav-item" role="presentation">
              <button className="nav-link" id="cost-tab" data-bs-toggle="tab" data-bs-target="#cost-pane" type="button" role="tab" aria-controls="cost-pane" aria-selected="false">
                True Cost Calculator
              </button>
            </li>
            <li className="nav-item" role="presentation">
              <button className="nav-link" id="sup-tab" data-bs-toggle="tab" data-bs-target="#sup-pane" type="button" role="tab" aria-controls="sup-pane" aria-selected="false">
                Supplier Reliability
              </button>
            </li>
          </ul>
        </div>

        <div className="card-body st-band-workspace tab-content">
          <div className="tab-pane fade show active" id="ships-pane" role="tabpanel" aria-labelledby="ships-tab" tabIndex={0}>
            <DataGridToolbar
              searchId="ship-search"
              searchLabel="Search container or port"
              searchValue={shipSearch}
              onSearchChange={setShipSearch}
              searchPlaceholder="Try MSCU or Xiamen"
              filters={[
                {
                  id: "ship-status-filter",
                  label: "Status",
                  value: shipFilter,
                  onChange: setShipFilter,
                  options: [
                    { value: "ALL", label: "All ships" },
                    { value: "WAITING", label: "Waiting" },
                    { value: "CLEARED", label: "Cleared" },
                    { value: "HIGH", label: "High Risk" },
                  ],
                },
              ]}
              totalShowing={filteredShips.length}
              totalAll={containers.length}
              onExportCsv={() =>
                exportRowsToCsv(
                  "sportstrade-containers.csv",
                  ["Container", "Vessel", "Origin", "Risk", "Cleared"],
                  filteredShips.map((c) => [c.containerNo, c.vessel, c.originPort, c.risk.band, c.customsCleared ? "Yes" : "No"]),
                )
              }
            />
            <div className="table-responsive border rounded">
              <table className="table table-hover align-middle mb-0">
                <caption className="visually-hidden">Containers arriving in Malta</caption>
                <thead>
                  <tr>
                    <th scope="col">Container</th>
                    <th scope="col">Vessel / From</th>
                    <th scope="col">Delay Risk</th>
                    <th scope="col" className="text-end">Papers Signed</th>
                    <th scope="col">Status</th>
                    {canManageContainers && <th scope="col" className="text-end">Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {filteredShips.map((c) => {
                    const verified = c.documents.filter((d) => d.verified).length;
                    return (
                      <tr key={c.containerNo}>
                        <td className="num fw-semibold">{c.containerNo}</td>
                        <td>
                          <div>{c.vessel}</div>
                          <div className="small text-body-secondary">{c.originPort}</div>
                        </td>
                        <td>
                          <span className={`st-status ${c.risk.band === "HIGH" ? "st-tone-amber" : "st-tone-teal"}`}>
                            {c.risk.band === "HIGH" ? "High Risk" : "On Time"}
                          </span>
                        </td>
                        <td className="num text-end">{verified} of {c.documents.length}</td>
                        <td>{c.customsCleared ? "Cleared" : "Waiting"}</td>
                        {canManageContainers && (
                          <td className="text-end">
                            <div className="d-inline-flex gap-2">
                              <button
                                type="button"
                                className="btn btn-outline-secondary btn-sm-table"
                                onClick={() => {
                                  setForm({
                                    mode: "edit",
                                    containerNo: c.containerNo,
                                    vessel: c.vessel,
                                    originPort: c.originPort,
                                    dwellHours: 24,
                                    verifyAllDocs: c.customsCleared,
                                  });
                                  setModalOpen(true);
                                }}
                              >
                                Edit
                              </button>
                              <button type="button" className="btn btn-outline-secondary btn-sm-table" disabled={loading} onClick={() => deleteShip(c.containerNo)}>
                                Delete
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="tab-pane fade" id="cost-pane" role="tabpanel" aria-labelledby="cost-tab" tabIndex={0}>
            <div className="st-cost-bar mb-3" aria-label="Shipment cost split">
              <div className="st-cost-seg" style={{ width: "68%", background: "#1d4ed8" }}>Goods 68%</div>
              <div className="st-cost-seg" style={{ width: "16%", background: "#0f766e" }}>Shipping</div>
              <div className="st-cost-seg" style={{ width: "16%", background: "#b45309" }}>Tax &amp; Port</div>
            </div>
            <div className="row g-3 align-items-end mb-3">
              <div className="col-md-4">
                <label htmlFor="fx-select" className="form-label small fw-semibold">Dollar Exchange Rate</label>
                <select id="fx-select" className="form-select" value={fxScenario} onChange={(e) => setFxScenario(e.target.value as typeof fxScenario)}>
                  <option value="BASE_EUR_USD_108">Normal Rate (1.08)</option>
                  <option value="USD_SPIKE_100">Stronger Dollar (+8%)</option>
                  <option value="EUR_STRONG_115">Stronger Euro (1.15)</option>
                </select>
              </div>
              <div className="col-md-4">
                <label className="d-inline-flex align-items-center gap-2 fw-medium" style={{ minHeight: "44px", cursor: "pointer" }}>
                  <input type="checkbox" checked={ftaOn} onChange={(e) => setFtaOn(e.target.checked)} />
                  Include EU Duty-Free Certificate
                </label>
              </div>
              <div className="col-md-4 text-md-end">
                <button type="button" className="btn btn-outline-secondary" disabled={loading} onClick={runLandedCost}>
                  Update Item Costs
                </button>
              </div>
            </div>
            <div className="alert alert-info small mb-3" role="note">
              <strong>Formula (ex VAT):</strong> Factory FOB (EUR {calcResult.totalFobEur}) + Ocean Freight (EUR {calcResult.totalFreightEur}) + Marine Insurance 0.65% (EUR {calcResult.totalInsuranceEur}) + Malta Port THC (EUR {calcResult.totalPortThcEur}) + Customs Duty (EUR {calcResult.totalDutyEur}) + Hal Far Haulage (EUR {calcResult.totalHaulageEur}) = <strong>EUR {calcResult.totalLandedExVatEur}</strong> (conservation check: {calcResult.conservationVerified ? "EXACT EUR 0.00 GAP" : "CHECK"}).
            </div>
            <div className="table-responsive border rounded" tabIndex={0}>
              <table className="table table-hover align-middle mb-0">
                <caption className="visually-hidden">Complete landed cost breakdown for each product</caption>
                <thead>
                  <tr>
                    <th scope="col">Item Code</th>
                    <th scope="col" className="text-end">Qty</th>
                    <th scope="col" className="text-end">Factory FOB</th>
                    <th scope="col" className="text-end">Ocean Freight</th>
                    <th scope="col" className="text-end">Insurance</th>
                    <th scope="col" className="text-end">Port THC</th>
                    <th scope="col" className="text-end">Customs Duty</th>
                    <th scope="col" className="text-end">Hal Far Haulage</th>
                    <th scope="col" className="text-end">Total Landed</th>
                    <th scope="col" className="text-end">Unit Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {calcLines.map((l) => (
                    <tr key={l.sku}>
                      <td className="num fw-semibold">{l.sku}</td>
                      <td className="num text-end">{l.quantity}</td>
                      <td className="num text-end">EUR {l.fobTotalEur}</td>
                      <td className="num text-end">EUR {l.freightAllocatedEur}</td>
                      <td className="num text-end">EUR {l.insuranceEur}</td>
                      <td className="num text-end">EUR {l.portThcAllocatedEur}</td>
                      <td className="num text-end">{l.dutyRatePct} (EUR {l.dutyEur})</td>
                      <td className="num text-end">EUR {l.haulageAllocatedEur}</td>
                      <td className="num text-end fw-semibold">EUR {l.totalLandedExVatEur}</td>
                      <td className="num text-end fw-bold">EUR {l.unitLandedExVatEur}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="table-light fw-bold">
                  <tr>
                    <th scope="row">Totals</th>
                    <td className="num text-end">{calcLines.reduce((acc, l) => acc + l.quantity, 0)}</td>
                    <td className="num text-end">EUR {calcResult.totalFobEur}</td>
                    <td className="num text-end">EUR {calcResult.totalFreightEur}</td>
                    <td className="num text-end">EUR {calcResult.totalInsuranceEur}</td>
                    <td className="num text-end">EUR {calcResult.totalPortThcEur}</td>
                    <td className="num text-end">EUR {calcResult.totalDutyEur}</td>
                    <td className="num text-end">EUR {calcResult.totalHaulageEur}</td>
                    <td className="num text-end">EUR {calcResult.totalLandedExVatEur}</td>
                    <td className="num text-end">Exact</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          <div className="tab-pane fade" id="sup-pane" role="tabpanel" aria-labelledby="sup-tab" tabIndex={0}>
            <DataGridToolbar
              searchId="sup-search"
              searchLabel="Search supplier"
              searchValue={supSearch}
              onSearchChange={setSupSearch}
              searchPlaceholder="Try Quanzhou or Porto"
              filters={[
                {
                  id: "sup-tier-filter",
                  label: "Rating",
                  value: supTier,
                  onChange: setSupTier,
                  options: [
                    { value: "ALL", label: "All ratings" },
                    { value: "A-Preferred", label: "A-Preferred" },
                    { value: "B-Approved", label: "B-Approved" },
                    { value: "C-Probation", label: "C-Probation" },
                  ],
                },
              ]}
              totalShowing={filteredSups.length}
              totalAll={suppliers.length}
            />
            <div className="table-responsive border rounded">
              <table className="table table-hover align-middle mb-0">
                <caption className="visually-hidden">Supplier reliability scorecard</caption>
                <thead>
                  <tr>
                    <th scope="col">Supplier</th>
                    <th scope="col">Country</th>
                    <th scope="col" className="text-end">On Time %</th>
                    <th scope="col" className="text-end">Avg Days</th>
                    <th scope="col" className="text-end">Faulty %</th>
                    <th scope="col">Rating</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSups.map((s) => (
                    <tr key={s.code}>
                      <td className="fw-medium">{s.name}</td>
                      <td>{s.country}</td>
                      <td className="num text-end">{s.otifPct}%</td>
                      <td className="num text-end">{s.leadTimeMeanDays}</td>
                      <td className="num text-end">{s.defectRatePct}%</td>
                      <td>
                        <span className={`st-status ${s.tier === "A-Preferred" ? "st-tone-teal" : "st-tone-amber"}`}>
                          {s.tier}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      <CrudModal
        open={modalOpen}
        title={form.mode === "create" ? "Add Container Shipment" : `Edit ${form.containerNo}`}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={saveContainer}>
          <div className="row g-3">
            <div className="col-md-6">
              <label htmlFor="ship-no" className="form-label small fw-semibold">Container Number</label>
              <input id="ship-no" className="form-control" required disabled={form.mode === "edit"} value={form.containerNo} onChange={(e) => setForm({ ...form, containerNo: e.target.value })} placeholder="MSCU9920114 [SYNTH]" />
            </div>
            <div className="col-md-6">
              <label htmlFor="ship-vessel" className="form-label small fw-semibold">Vessel Name</label>
              <input id="ship-vessel" className="form-control" required value={form.vessel} onChange={(e) => setForm({ ...form, vessel: e.target.value })} />
            </div>
            <div className="col-md-6">
              <label htmlFor="ship-port" className="form-label small fw-semibold">Origin Port</label>
              <input id="ship-port" className="form-control" required value={form.originPort} onChange={(e) => setForm({ ...form, originPort: e.target.value })} />
            </div>
            <div className="col-md-6">
              <label htmlFor="ship-dwell" className="form-label small fw-semibold">Port Dwell Hours</label>
              <input id="ship-dwell" type="number" className="form-control" value={form.dwellHours} onChange={(e) => setForm({ ...form, dwellHours: Number(e.target.value) })} />
            </div>
            <div className="col-12">
              <label className="d-inline-flex align-items-center gap-2 fw-medium" style={{ minHeight: "44px", cursor: "pointer" }}>
                <input type="checkbox" checked={form.verifyAllDocs} onChange={(e) => setForm({ ...form, verifyAllDocs: e.target.checked })} />
                Mark all 6 customs documents verified
              </label>
            </div>
          </div>
          <div className="d-flex justify-content-end gap-2 mt-4">
            <button type="button" className="btn btn-outline-secondary" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={loading}>Save Container</button>
          </div>
        </form>
      </CrudModal>
    </ErpShell>
  );
}
