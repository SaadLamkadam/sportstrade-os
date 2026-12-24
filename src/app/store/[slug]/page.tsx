"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ErpShell } from "@/components/ErpShell";
import { useTrade } from "@/components/TradeProvider";

export default function StorefrontPage() {
  const params = useParams<{ slug: string }>();
  const slug = String(params?.slug ?? "malta-athletics");
  const { snap, loading, callApi } = useTrade();
  const [customerName, setCustomerName] = useState("Valletta Club Member");
  const [riskSignal, setRiskSignal] = useState<"standard" | "bot" | "overdue_b2b">("standard");
  const [qtyMap, setQtyMap] = useState<Record<string, number>>({});
  const [note, setNote] = useState<string | null>(null);
  const [noteWarn, setNoteWarn] = useState(false);

  const shop = (snap?.shops ?? []).find((s) => s.slug === slug) ?? snap?.shops?.[0];
  const inventory = snap?.inventory ?? [];
  const discountFactor = 1 - (shop?.discountPct ?? 0) / 100;
  const vatRate = shop?.vatRatePct ?? 18;

  const lineErrors: Record<string, string> = {};
  for (const v of inventory) {
    const key = `${v.sku}|${v.size}|${v.color}`;
    const q = qtyMap[key] ?? 0;
    if (!Number.isInteger(q) || q < 0) {
      lineErrors[key] = "Whole non-negative integers only.";
    } else if (q > v.available) {
      lineErrors[key] = `Max available: ${v.available}.`;
    }
  }
  const hasValidationError = Object.keys(lineErrors).length > 0;

  const selectedLines = inventory
    .map((v) => {
      const key = `${v.sku}|${v.size}|${v.color}`;
      return { ...v, key, quantity: qtyMap[key] ?? 0 };
    })
    .filter((l) => l.quantity > 0);

  const subtotal = selectedLines.reduce(
    (sum, l) => sum + Number(l.msrpExVatEur) * discountFactor * l.quantity,
    0,
  );
  const vat = subtotal * (vatRate / 100);
  const total = subtotal + vat;

  const placeOrder = async () => {
    const res = await callApi("Checkout storefront order", "/api/v1/shops/checkout", {
      method: "POST",
      body: {
        shopSlug: shop?.slug ?? slug,
        customerName,
        riskSignal,
        lines: selectedLines.map((l) => ({
          sku: l.sku,
          size: l.size,
          color: l.color,
          quantity: l.quantity,
        })),
      },
    });
    if (!res.ok) {
      setNoteWarn(true);
      setNote(String(res.detail ?? "Please enter at least one quantity before checkout."));
    } else {
      const ord = res.order as { id: string; status: string; firedRules: string[] } | undefined;
      if (ord?.status === "HOLD_REVIEW") {
        setNoteWarn(true);
        setNote(`Order ${ord.id} held for manager review (${ord.firedRules.join(", ")}). Stock is protected.`);
      } else {
        setNoteWarn(false);
        setNote(`Order ${ord?.id ?? ""} confirmed! Stock reserved and sent to Hal Far pick queue.`);
        setQtyMap({});
      }
    }
  };

  return (
    <ErpShell breadcrumb={shop?.name ?? "Storefront"}>
      <section className="card shadow-sm mb-3 st-band-compact" aria-label="Storefront header">
        <div className="row g-3 align-items-center">
          <div className="col-lg-8">
            <h1 className="mb-1">{shop?.name ?? "Live Storefront"}</h1>
            <p className="text-body-secondary mb-0">
              {shop?.tagline ?? "Select sizes in the matrix below to test live checkout."}
              {shop ? ` Channel discount: ${shop.discountPct}%. VAT: ${shop.vatRatePct}%.` : ""}
            </p>
          </div>
          <div className="col-lg-4 d-flex flex-wrap gap-2 justify-content-lg-end">
            <Link href="/shops" className="btn btn-outline-secondary">Back to Shops</Link>
            <Link href="/orders" className="btn btn-outline-secondary">View Orders</Link>
          </div>
        </div>
      </section>

      {note && (
        <div className={`alert ${noteWarn ? "alert-warning" : "alert-success"} mb-3`} role="status">
          {note}
        </div>
      )}

      <div className="row g-3">
        <div className="col-lg-8">
          <div className="card shadow-sm st-band-workspace">
            <h2 className="mb-1">Size-Matrix Quick Order</h2>
            <p className="small text-body-secondary mb-3">
              Enter quantities across sizes in one grid. Live stock comes straight from the ledger.
            </p>
            <div className="table-responsive border rounded" tabIndex={0}>
              <table className="table table-hover align-middle mb-0">
                <caption className="visually-hidden">Storefront product and size matrix</caption>
                <thead>
                  <tr>
                    <th scope="col">Product</th>
                    <th scope="col">Size / Color</th>
                    <th scope="col" className="text-end">Unit Price</th>
                    <th scope="col" className="text-end">Available</th>
                    <th scope="col" style={{ width: "120px" }}>Qty</th>
                  </tr>
                </thead>
                <tbody>
                  {inventory.map((v) => {
                    const key = `${v.sku}|${v.size}|${v.color}`;
                    const channelPrice = (Number(v.msrpExVatEur) * discountFactor).toFixed(2);
                    return (
                      <tr key={key}>
                        <td>
                          <div className="fw-semibold">{v.title}</div>
                          <div className="small text-body-secondary num">{v.sku}</div>
                        </td>
                        <td>{v.size} / {v.color}</td>
                        <td className="num text-end">EUR {channelPrice}</td>
                        <td className="num text-end">{v.available}</td>
                        <td>
                          <label htmlFor={`qty-${key}`} className="visually-hidden">
                            Quantity for {v.sku} {v.size}
                          </label>
                          <input
                            id={`qty-${key}`}
                            type="number"
                            min={0}
                            max={v.available}
                            step={1}
                            className={`form-control num ${lineErrors[key] ? "is-invalid" : ""}`}
                            value={qtyMap[key] ?? 0}
                            onChange={(e) => {
                              const raw = e.target.value;
                              const parsed = raw === "" ? 0 : Number(raw);
                              setQtyMap((prev) => ({
                                ...prev,
                                [key]: Number.isNaN(parsed) ? -1 : parsed,
                              }));
                            }}
                          />
                          {lineErrors[key] && (
                            <div className="invalid-feedback d-block small">
                              {lineErrors[key]}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="col-lg-4">
          <div className="card shadow-sm st-band-workspace">
            <h2 className="mb-3">Checkout Summary</h2>
            <div className="mb-3">
              <label htmlFor="chk-customer" className="form-label small fw-semibold">Customer / Club Name</label>
              <input
                id="chk-customer"
                className="form-control"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
              />
            </div>
            <div className="mb-3">
              <label htmlFor="chk-risk" className="form-label small fw-semibold">Test Scenario Signal</label>
              <select
                id="chk-risk"
                className="form-select"
                value={riskSignal}
                onChange={(e) => setRiskSignal(e.target.value as typeof riskSignal)}
              >
                <option value="standard">Standard Buyer (Allow)</option>
                <option value="bot">Size-Sweep Bot (Hold Fraud)</option>
                <option value="overdue_b2b">Overdue 60d Account (Hold Credit)</option>
              </select>
            </div>

            <div className="border-top pt-3 mb-3 small">
              <div className="d-flex justify-content-between mb-1">
                <span className="text-body-secondary">Subtotal (ex VAT)</span>
                <span className="num fw-medium">EUR {subtotal.toFixed(2)}</span>
              </div>
              <div className="d-flex justify-content-between mb-1">
                <span className="text-body-secondary">VAT ({vatRate}%)</span>
                <span className="num fw-medium">EUR {vat.toFixed(2)}</span>
              </div>
              <div className="d-flex justify-content-between fs-6 fw-bold pt-2 border-top">
                <span>Total</span>
                <span className="num">EUR {total.toFixed(2)}</span>
              </div>
            </div>

            <button
              type="button"
              className="btn btn-primary w-100"
              disabled={loading || selectedLines.length === 0 || hasValidationError}
              onClick={placeOrder}
            >
              Buy Now: Place Order
            </button>
          </div>
        </div>
      </div>
    </ErpShell>
  );
}
