"use client";

import { useEffect, useState } from "react";
import { ErpShell } from "@/components/ErpShell";
import { useTrade } from "@/components/TradeProvider";
import { PageHeaderCard } from "@/components/FormControls";

interface PosRegisterRow {
  registerId: string;
  label: string;
  locationId: string;
  shopSlug: string;
  zRead: {
    receiptCount: number;
    itemsSold: number;
    grossSalesEur: string;
    vatCollectedEur: string;
    sandboxTenderEur: string;
    giftCardTenderEur: string;
  };
  transactions: Array<{
    id: string;
    orderId: string;
    totalIncVatEur: string;
    vatEur: string;
    tenderType: string;
    itemCount: number;
    createdAtUtc: string;
  }>;
}

export default function PosPage() {
  const { snap, loading, callApi } = useTrade();
  const [registers, setRegisters] = useState<PosRegisterRow[]>([]);
  const [selectedReg, setSelectedReg] = useState("POS-SLIEMA-01");
  const [selectedSkuKey, setSelectedSkuKey] = useState("RUN-TRAIL-02|EU 42|Slate");
  const [qty, setQty] = useState(1);
  const [promoCode, setPromoCode] = useState("");
  const [giftCardCode, setGiftCardCode] = useState("");
  const [tenderType, setTenderType] = useState<"POS_SANDBOX_TENDER" | "GIFT_CARD_STORE_CREDIT">("POS_SANDBOX_TENDER");
  const [note, setNote] = useState<string | null>(null);
  const [noteWarn, setNoteWarn] = useState(false);

  const loadRegisters = async () => {
    const res = await fetch("/api/v1/commerce/pos");
    if (res.ok) {
      const json = (await res.json()) as { registers?: PosRegisterRow[] };
      setRegisters(json.registers ?? []);
    }
  };

  useEffect(() => {
    void loadRegisters();
  }, []);

  const inventory = snap?.inventory ?? [];
  const activeReg = registers.find((r) => r.registerId === selectedReg) ?? registers[0];

  const completeSale = async (e: React.FormEvent) => {
    e.preventDefault();
    const [sku, size, color] = selectedSkuKey.split("|");
    const res = await callApi("Complete POS sandbox sale", "/api/v1/commerce/pos", {
      method: "POST",
      body: {
        registerId: selectedReg,
        tenderType,
        promoCode: promoCode.trim() || undefined,
        giftCardCode: giftCardCode.trim() || undefined,
        lines: [{ sku, size, color, quantity: Number(qty) }],
      },
    });
    if (!res.ok) {
      setNoteWarn(true);
      setNote(String(res.detail ?? "POS sale blocked."));
      return;
    }
    const rcp = res.receipt as { id?: string; totalIncVatEur?: string } | undefined;
    setNoteWarn(false);
    setNote(`Receipt ${rcp?.id ?? ""} posted (EUR ${rcp?.totalIncVatEur ?? "0.00"}, ${tenderType}). Balanced journal recorded.`);
    await loadRegisters();
  };

  return (
    <ErpShell breadcrumb="Outlet & Store POS">
      <PageHeaderCard
        title="In-store and Hal Far outlet POS"
        description="Sandbox retail register with promo codes, gift card tender, live stock deduction, and Z-read close summary."
      />

      {note && (
        <div className={`alert ${noteWarn ? "alert-warning" : "alert-success"} mb-3`} role="status">
          {note}
        </div>
      )}

      <div className="row g-3">
        <div className="col-lg-6">
          <section className="card shadow-sm st-band-workspace" aria-label="POS checkout terminal">
            <h2 className="h5 mb-3">Register Sale (Sandbox Tender)</h2>
            <form onSubmit={completeSale}>
              <div className="mb-3">
                <label htmlFor="pos-reg" className="form-label small fw-semibold">Register</label>
                <select id="pos-reg" className="form-select" value={selectedReg} onChange={(e) => setSelectedReg(e.target.value)}>
                  <option value="POS-SLIEMA-01">POS-SLIEMA-01 (Sliema Strand Retail)</option>
                  <option value="POS-HALFAR-OUTLET-01">POS-HALFAR-OUTLET-01 (Hal Far Outlet)</option>
                </select>
              </div>
              <div className="mb-3">
                <label htmlFor="pos-sku" className="form-label small fw-semibold">Product / Size / Color</label>
                <select id="pos-sku" className="form-select" value={selectedSkuKey} onChange={(e) => setSelectedSkuKey(e.target.value)}>
                  {inventory.map((v) => {
                    const key = `${v.sku}|${v.size}|${v.color}`;
                    return (
                      <option key={key} value={key}>
                        {v.sku} - {v.title} ({v.size} / {v.color}) | Avail: {v.available} | EUR {v.msrpExVatEur}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div className="row g-2 mb-3">
                <div className="col-4">
                  <label htmlFor="pos-qty" className="form-label small fw-semibold">Qty</label>
                  <input id="pos-qty" type="number" min={1} className="form-control num" value={qty} onChange={(e) => setQty(Number(e.target.value) || 1)} />
                </div>
                <div className="col-8">
                  <label htmlFor="pos-tender" className="form-label small fw-semibold">Tender Type</label>
                  <select id="pos-tender" className="form-select" value={tenderType} onChange={(e) => setTenderType(e.target.value as typeof tenderType)}>
                    <option value="POS_SANDBOX_TENDER">POS Sandbox Cash / Card Tender</option>
                    <option value="GIFT_CARD_STORE_CREDIT">Gift Card / Store Credit</option>
                  </select>
                </div>
              </div>
              <div className="row g-2 mb-3">
                <div className="col-6">
                  <label htmlFor="pos-promo" className="form-label small fw-semibold">Promo Code (optional)</label>
                  <input id="pos-promo" className="form-control" placeholder="MALTA10" value={promoCode} onChange={(e) => setPromoCode(e.target.value)} />
                </div>
                <div className="col-6">
                  <label htmlFor="pos-gc" className="form-label small fw-semibold">Gift Card (if selected)</label>
                  <input id="pos-gc" className="form-control" placeholder="GC-MT-2026-1001" value={giftCardCode} onChange={(e) => setGiftCardCode(e.target.value)} />
                </div>
              </div>
              <button type="submit" className="btn btn-primary" disabled={loading}>
                Complete sandbox sale
              </button>
            </form>
          </section>
        </div>

        <div className="col-lg-6">
          <section className="card shadow-sm st-band-workspace" aria-label="Z-read summary">
            <h2 className="h5 mb-3">Z-Read Daily Close ({activeReg?.registerId ?? selectedReg})</h2>
            <div className="row g-2 mb-3">
              <div className="col-6">
                <div className="border rounded p-2">
                  <div className="small text-body-secondary">Gross Sales</div>
                  <div className="fs-5 fw-bold num">EUR {activeReg?.zRead.grossSalesEur ?? "0.00"}</div>
                </div>
              </div>
              <div className="col-6">
                <div className="border rounded p-2">
                  <div className="small text-body-secondary">Malta VAT (18%)</div>
                  <div className="fs-5 fw-bold num">EUR {activeReg?.zRead.vatCollectedEur ?? "0.00"}</div>
                </div>
              </div>
            </div>
            <div className="table-responsive border rounded">
              <table className="table table-sm table-hover mb-0">
                <caption className="visually-hidden">Recent POS receipts</caption>
                <thead>
                  <tr>
                    <th scope="col">Receipt</th>
                    <th scope="col">Tender</th>
                    <th scope="col" className="text-end">Total EUR</th>
                  </tr>
                </thead>
                <tbody>
                  {(activeReg?.transactions ?? []).length === 0 ? (
                    <tr><td colSpan={3} className="text-body-secondary small py-3 text-center">No sales recorded on this register yet.</td></tr>
                  ) : (
                    (activeReg?.transactions ?? []).map((tx) => (
                      <tr key={tx.id}>
                        <td className="num">{tx.id}</td>
                        <td className="small">{tx.tenderType}</td>
                        <td className="num text-end">{tx.totalIncVatEur}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    </ErpShell>
  );
}
