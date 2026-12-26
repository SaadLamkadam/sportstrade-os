"use client";

import { useEffect, useState } from "react";
import { ErpShell } from "@/components/ErpShell";

interface AnalyticsPayload {
  tenantId: string;
  generatedAtUtc: string;
  metrics: {
    totalOnHandUnits: number;
    totalAvailableUnits: number;
    inventoryCostEur: number;
    blendedGrossMarginPct: number;
    avgSupplierOtifPct: number;
    totalArOpenEur: number;
    totalOverdue60dEur: number;
    ordersCount: number;
    returnsCount: number;
    returnsRatePct: number;
  };
  stockCoverBySku: Array<{
    sku: string;
    size: string;
    color: string;
    onHand: number;
    available: number;
    unitCostEur: number;
    msrpExVatEur: number;
  }>;
}

export default function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch("/api/v1/analytics");
        const json = (await res.json()) as AnalyticsPayload & { ok?: boolean };
        if (!res.ok) {
          setError("Could not load analytics from ledger.");
          return;
        }
        setData(json);
      } catch {
        setError("Network error while loading analytics.");
      }
    })();
  }, []);

  return (
    <ErpShell breadcrumb="Analytics">
      <section className="card shadow-sm mb-3 st-band-compact" aria-label="Analytics header">
        <div className="row g-3 align-items-center">
          <div className="col-lg-8">
            <h1 className="mb-1">Operator Analytics (Ledger-Computed)</h1>
            <p className="text-body-secondary mb-0">
              All metrics below are computed dynamically from live synthetic ledger, supplier, AR, and returns records.
            </p>
          </div>
          <div className="col-lg-4 d-flex gap-2 justify-content-lg-end">
            <a href="/api/v1/analytics?format=csv" className="btn btn-primary btn-sm">
              Export CSV
            </a>
          </div>
        </div>
      </section>

      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}

      {data && (
        <>
          <div className="row g-3 mb-3">
            <div className="col-md-6 col-xl-3">
              <div className="card shadow-sm p-3 h-100">
                <div className="small text-body-secondary">Blended Gross Margin</div>
                <div className="h4 num mb-0">{data.metrics.blendedGrossMarginPct}%</div>
              </div>
            </div>
            <div className="col-md-6 col-xl-3">
              <div className="card shadow-sm p-3 h-100">
                <div className="small text-body-secondary">Inventory Cost Value</div>
                <div className="h4 num mb-0">EUR {data.metrics.inventoryCostEur.toLocaleString()}</div>
              </div>
            </div>
            <div className="col-md-6 col-xl-3">
              <div className="card shadow-sm p-3 h-100">
                <div className="small text-body-secondary">Avg Supplier OTIF</div>
                <div className="h4 num mb-0">{data.metrics.avgSupplierOtifPct}%</div>
              </div>
            </div>
            <div className="col-md-6 col-xl-3">
              <div className="card shadow-sm p-3 h-100">
                <div className="small text-body-secondary">Open AR / Overdue 60d+</div>
                <div className="h5 num mb-0">
                  EUR {data.metrics.totalArOpenEur.toLocaleString()} / {data.metrics.totalOverdue60dEur.toLocaleString()}
                </div>
              </div>
            </div>
          </div>

          <section className="card shadow-sm st-band-workspace" aria-label="Stock cover by SKU">
            <h2 className="h5 mb-2">Stock Cover by SKU &amp; Size</h2>
            <div className="table-responsive border rounded" tabIndex={0}>
              <table className="table table-hover align-middle mb-0">
                <caption className="visually-hidden">Stock cover and unit economics by SKU and size</caption>
                <thead>
                  <tr>
                    <th scope="col">SKU</th>
                    <th scope="col">Size / Color</th>
                    <th scope="col" className="text-end">On Hand</th>
                    <th scope="col" className="text-end">Available</th>
                    <th scope="col" className="text-end">Unit Cost (EUR)</th>
                    <th scope="col" className="text-end">MSRP ex-VAT (EUR)</th>
                  </tr>
                </thead>
                <tbody>
                  {data.stockCoverBySku.map((row) => (
                    <tr key={`${row.sku}-${row.size}-${row.color}`}>
                      <td className="fw-semibold">{row.sku}</td>
                      <td>{row.size} / {row.color}</td>
                      <td className="num text-end">{row.onHand}</td>
                      <td className="num text-end">{row.available}</td>
                      <td className="num text-end">{row.unitCostEur.toFixed(2)}</td>
                      <td className="num text-end">{row.msrpExVatEur.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </ErpShell>
  );
}
