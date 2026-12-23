"use client";

import { useState } from "react";
import { Layers } from "lucide-react";
import { ErpShell } from "@/components/ErpShell";
import { useTrade } from "@/components/TradeProvider";

interface ReplenishResult {
  sku: string;
  safetyStockUnits: number;
  reorderPointUnits: number;
  snappedPoQty: number;
  estimatedCbm: number;
  containerFillPct40Hc: number;
  sizeCurveBreakdown: Array<{ size: string; weightPct: number; units: number }>;
}

export default function InventoryPage() {
  const { snap, loading, callApi } = useTrade();
  const [filter, setFilter] = useState("");
  const [category, setCategory] = useState<"Footwear" | "Padel" | "Triathlon" | "Football">("Footwear");
  const [monthIdx, setMonthIdx] = useState(8);
  const [zScore, setZScore] = useState(1.65);
  const [opt, setOpt] = useState<ReplenishResult | null>(null);

  const q = filter.trim().toLowerCase();
  const rows = (snap?.inventory ?? []).filter(
    (v) => !q || `${v.sku} ${v.title} ${v.size} ${v.color} ${v.category}`.toLowerCase().includes(q),
  );

  const runOptimize = async () => {
    const res = await callApi("Run seasonal replenishment optimizer", "/api/v1/replenishment/optimize", {
      method: "POST",
      body: { category, monthIndex0to11: monthIdx, serviceLevelZ: zScore, currentAvailable: 140, inTransit: 80 },
    });
    if (res.result) {
      setOpt(res.result as ReplenishResult);
    }
  };

  return (
    <ErpShell breadcrumb="Inventory & Planning / Size-Color Ledger & MOQ Optimizer">
      <div className="bs-panel panel-primary">
        <div className="bs-panel-heading">
          <span>Event-Sourced Size-Color Availability Matrix</span>
          <span className="mono" style={{ fontSize: "0.75rem" }}>HAL FAR DC</span>
        </div>
        <div className="bs-panel-body">
          <div style={{ marginBottom: "0.85rem", maxWidth: "20rem" }}>
            <label htmlFor="sku-filter" className="field-label">Filter SKU / Size / Color</label>
            <input
              id="sku-filter"
              className="field-input"
              style={{ width: "100%" }}
              placeholder="e.g. RUN-CARB, EU 42, Teal"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
          </div>
          <div className="table-wrap">
            <table className="bs-table">
              <caption>Live SKU-Size-Color stock projection (immutable ledger)</caption>
              <thead>
                <tr>
                  <th scope="col">SKU</th>
                  <th scope="col">Size / Color</th>
                  <th scope="col">Bin (Zone)</th>
                  <th scope="col">Landed EUR</th>
                  <th scope="col">On Hand</th>
                  <th scope="col">Reserved</th>
                  <th scope="col">Allocated</th>
                  <th scope="col">Available</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((v) => (
                  <tr key={`${v.sku}-${v.size}-${v.color}`}>
                    <td className="mono">{v.sku}</td>
                    <td>{v.size} / {v.color}</td>
                    <td className="mono">{v.warehouseBin} ({v.abcZone})</td>
                    <td className="num">{v.unitLandedCostEur}</td>
                    <td className="num">{v.onHand}</td>
                    <td className="num">{v.reserved}</td>
                    <td className="num">{v.allocated}</td>
                    <td className="num"><strong>{v.available}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="actions">
            <button
              type="button"
              className="btn btn-bs-primary"
              disabled={loading}
              onClick={() =>
                callApi("Reserve 5 units (idempotent)", "/api/v1/inventory/events", {
                  method: "POST",
                  idempotencyKey: "demo-reserve-eu42-5",
                  body: {
                    eventType: "STOCK_RESERVED",
                    sku: "RUN-CARB-01",
                    size: "EU 42",
                    color: "Harbor Teal",
                    warehouseBin: "HF-A01-02",
                    quantityDelta: 0,
                    reservedDelta: 5,
                    allocatedDelta: 0,
                    referenceId: "ORD-DEMO-42",
                  },
                })
              }
            >
              <Layers size={16} aria-hidden="true" />
              Reserve 5x EU 42 (Idempotent)
            </button>
            <button
              type="button"
              className="btn btn-bs-warning"
              disabled={loading}
              onClick={() =>
                callApi("Mutated replay conflict test", "/api/v1/inventory/events", {
                  method: "POST",
                  idempotencyKey: "demo-reserve-eu42-5",
                  body: {
                    eventType: "STOCK_RESERVED",
                    sku: "RUN-CARB-01",
                    size: "EU 42",
                    color: "Harbor Teal",
                    warehouseBin: "HF-A01-02",
                    quantityDelta: 0,
                    reservedDelta: 99,
                    allocatedDelta: 0,
                    referenceId: "ORD-DEMO-42",
                  },
                })
              }
            >
              Test Idempotency Conflict (409)
            </button>
          </div>
        </div>
      </div>

      <div className="bs-panel panel-info">
        <div className="bs-panel-heading">
          <span>Seasonal Size-Curve Forecast &amp; MOQ Replenishment Optimizer</span>
          <span className="bs-label label-info">EU 39-45 CURVE</span>
        </div>
        <div className="bs-panel-body">
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", alignItems: "flex-end" }}>
            <div>
              <label htmlFor="cat-sel" className="field-label">Category</label>
              <select id="cat-sel" className="field-input" value={category} onChange={(e) => setCategory(e.target.value as typeof category)}>
                <option value="Footwear">Footwear</option>
                <option value="Padel">Padel</option>
                <option value="Triathlon">Triathlon</option>
                <option value="Football">Football</option>
              </select>
            </div>
            <div>
              <label htmlFor="month-sel" className="field-label">Target Month</label>
              <select id="month-sel" className="field-input" value={monthIdx} onChange={(e) => setMonthIdx(Number(e.target.value))}>
                <option value={4}>May (Triathlon Peak)</option>
                <option value={8}>September (Running/Club Peak)</option>
                <option value={11}>December</option>
              </select>
            </div>
            <div>
              <label htmlFor="svc-sel" className="field-label">Service Level</label>
              <select id="svc-sel" className="field-input" value={zScore} onChange={(e) => setZScore(Number(e.target.value))}>
                <option value={1.65}>95% (Z=1.65)</option>
                <option value={2.05}>98% (Z=2.05)</option>
              </select>
            </div>
            <button type="button" className="btn btn-bs-info" disabled={loading} onClick={runOptimize}>
              Optimize Replenishment &amp; MOQ
            </button>
          </div>

          {opt && (
            <div style={{ marginTop: "1rem" }}>
              <p className="mono" style={{ fontSize: "0.82rem", color: "var(--ink)" }}>
                Safety Stock: <strong>{opt.safetyStockUnits}u</strong> | ROP: <strong>{opt.reorderPointUnits}u</strong> | Snapped PO Qty: <strong>{opt.snappedPoQty}u</strong> | 40ft HC Fill: <strong>{opt.containerFillPct40Hc}%</strong> ({opt.estimatedCbm} CBM)
              </p>
              <div className="table-wrap">
                <table className="bs-table">
                  <caption>Disaggregated EU size-curve purchase order units</caption>
                  <thead>
                    <tr>
                      <th scope="col">Size</th>
                      <th scope="col">Curve Weight %</th>
                      <th scope="col">Recommended PO Units</th>
                    </tr>
                  </thead>
                  <tbody>
                    {opt.sizeCurveBreakdown.map((b) => (
                      <tr key={b.size}>
                        <td className="mono">{b.size}</td>
                        <td className="num">{b.weightPct}%</td>
                        <td className="num"><strong>{b.units}</strong></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </ErpShell>
  );
}
