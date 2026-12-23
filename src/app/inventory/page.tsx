"use client";

import { useState } from "react";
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

const DEFAULT_PLAN: ReplenishResult = {
  sku: "RUN-CARB-01",
  safetyStockUnits: 145,
  reorderPointUnits: 787,
  snappedPoQty: 984,
  estimatedCbm: 10.82,
  containerFillPct40Hc: 16.0,
  sizeCurveBreakdown: [
    { size: "EU 39", weightPct: 8, units: 79 },
    { size: "EU 40", weightPct: 13, units: 128 },
    { size: "EU 41", weightPct: 19, units: 187 },
    { size: "EU 42", weightPct: 24, units: 236 },
    { size: "EU 43", weightPct: 18, units: 177 },
    { size: "EU 44", weightPct: 12, units: 118 },
    { size: "EU 45", weightPct: 6, units: 59 },
  ],
};

export default function InventoryPage() {
  const { snap, loading, callApi } = useTrade();
  const [filter, setFilter] = useState("");
  const [category, setCategory] = useState<"Footwear" | "Padel" | "Triathlon" | "Football">("Footwear");
  const [monthIdx, setMonthIdx] = useState(8);
  const [opt, setOpt] = useState<ReplenishResult>(DEFAULT_PLAN);
  const [note, setNote] = useState<string | null>(null);

  const q = filter.trim().toLowerCase();
  const rows = (snap?.inventory ?? []).filter(
    (v) => !q || `${v.sku} ${v.title} ${v.size} ${v.color} ${v.category}`.toLowerCase().includes(q),
  );

  const reserveFive = async () => {
    const res = await callApi("Reserve 5 pairs EU 42", "/api/v1/inventory/events", {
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
    });
    if (res.replayed) {
      setNote("Already reserved! Duplicate click safely ignored so stock is never double-booked.");
    } else {
      setNote("Reserved 5 pairs of EU 42 Running Shoes for Order ORD-DEMO-42.");
    }
  };

  const runOptimize = async () => {
    const res = await callApi("Update reorder plan", "/api/v1/replenishment/optimize", {
      method: "POST",
      body: { category, monthIndex0to11: monthIdx, serviceLevelZ: 1.65, currentAvailable: 140, inTransit: 80 },
    });
    if (res.result) {
      setOpt(res.result as ReplenishResult);
      setNote(`Reorder plan updated for ${category}. Rounded cleanly to full supplier boxes.`);
    }
  };

  return (
    <ErpShell breadcrumb="Stock by Size">
      <div className="vx-page-intro">
        <h1>Stock by Size &amp; Reorders</h1>
        <p>Check exact shoe sizes in the Hal Far warehouse. Reserve stock safely with double-click protection.</p>
      </div>

      {note && (
        <div className="vx-notice" role="status">
          {note}
        </div>
      )}

      <section className="vx-card" aria-labelledby="stock-title">
        <h2 id="stock-title">Live Warehouse Stock</h2>
        <div style={{ margin: "0.75rem 0", maxWidth: "22rem" }}>
          <label htmlFor="sku-filter" className="field-label">Search product, size, or color</label>
          <input
            id="sku-filter"
            className="vx-input"
            style={{ width: "100%" }}
            placeholder="Try EU 42 or Padel"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </div>

        <div className="table-wrap">
          <table className="vx-table">
            <caption>Available stock by size and color</caption>
            <thead>
              <tr>
                <th scope="col">Product</th>
                <th scope="col">Size / Color</th>
                <th scope="col">Shelf</th>
                <th scope="col">On Shelf</th>
                <th scope="col">Reserved</th>
                <th scope="col">Ready to Sell</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((v) => (
                <tr key={`${v.sku}-${v.size}-${v.color}`}>
                  <td><strong>{v.title}</strong></td>
                  <td>{v.size} / {v.color}</td>
                  <td className="mono">{v.warehouseBin}</td>
                  <td className="num">{v.onHand}</td>
                  <td className="num">{v.reserved}</td>
                  <td className="num">
                    <span className={`vx-status ${v.available > 60 ? "vx-status-ok" : "vx-status-warn"}`}>
                      {v.available} left
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="vx-actions">
          <button type="button" className="vx-btn vx-btn-primary" disabled={loading} onClick={reserveFive}>
            Reserve 5 Pairs (EU 42)
          </button>
        </div>
      </section>

      <section className="vx-card" aria-labelledby="plan-title">
        <h2 id="plan-title">Smart Reorder Planner</h2>
        <p>Recommended supplier order: <strong className="num">{opt.snappedPoQty} items</strong> ({opt.containerFillPct40Hc}% of a 40ft container).</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "1rem", alignItems: "flex-end", margin: "0.75rem 0" }}>
          <div>
            <label htmlFor="cat-sel" className="field-label">Sport Category</label>
            <select id="cat-sel" className="vx-select" value={category} onChange={(e) => setCategory(e.target.value as typeof category)}>
              <option value="Footwear">Running Shoes</option>
              <option value="Padel">Padel Rackets</option>
              <option value="Triathlon">Triathlon Wetsuits</option>
              <option value="Football">Match Footballs</option>
            </select>
          </div>
          <div>
            <label htmlFor="month-sel" className="field-label">Season</label>
            <select id="month-sel" className="vx-select" value={monthIdx} onChange={(e) => setMonthIdx(Number(e.target.value))}>
              <option value={4}>May (Summer Peak)</option>
              <option value={8}>September (Club Season)</option>
              <option value={11}>December</option>
            </select>
          </div>
          <button type="button" className="vx-btn" disabled={loading} onClick={runOptimize}>
            Update Reorder Plan
          </button>
        </div>

        <div className="table-wrap">
          <table className="vx-table">
            <caption>Recommended units to order per shoe size</caption>
            <thead>
              <tr>
                <th scope="col">Shoe Size</th>
                <th scope="col">Share of Sales</th>
                <th scope="col">Units to Order</th>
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
      </section>
    </ErpShell>
  );
}
