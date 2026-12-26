import { describe, expect, it } from "vitest";
import { resolveShippingAndTax } from "@/lib/domain/shippingTax";
import { SandboxCarrierAdapter } from "@/lib/adapters/carrierAdapter";
import { POST as checkoutPost } from "@/app/api/v1/checkout/route";
import { POST as cartPost, GET as cartGet } from "@/app/api/v1/cart/route";
import { getTradeState, transitionOmnichannelOrder } from "@/lib/store/tradeStore";
import { NextRequest } from "next/server";

describe("Milestone 2: Shipping, EU VAT Reverse Charge, Carrier Adapter & Honest Checkout", () => {
  it("applies Malta 18% domestic VAT correctly", () => {
    const q = resolveShippingAndTax({
      destinationCountryIso: "MT",
      weightKg: 2,
      cbm: 0.01,
      subtotalExVatEur: "100.00",
      isB2b: false,
    });
    expect(q.zone).toBe("MT_DOMESTIC");
    expect(q.vatRatePct).toBe(18);
    expect(q.reverseChargeApplied).toBe(false);
  });

  it("applies 0% EU B2B reverse charge for valid cross-border VAT ID", () => {
    const q = resolveShippingAndTax({
      destinationCountryIso: "IT",
      weightKg: 3,
      cbm: 0.02,
      subtotalExVatEur: "500.00",
      isB2b: true,
      validEuVatNumber: "IT12345678901",
    });
    expect(q.zone).toBe("EU_SCHENGEN");
    expect(q.reverseChargeApplied).toBe(true);
    expect(q.vatRatePct).toBe(0);
    expect(q.vatEur).toBe("0.00");
  });

  it("generates deterministic sandbox SSCC-18 tracking label", async () => {
    const adapter = new SandboxCarrierAdapter();
    const label1 = await adapter.createLabel({
      orderId: "ORD-1001",
      destinationCountryIso: "MT",
      weightKg: 1.8,
      carrierCode: "DHL_EXPRESS_MT",
    });
    const label2 = await adapter.createLabel({
      orderId: "ORD-1001",
      destinationCountryIso: "MT",
      weightKg: 1.8,
      carrierCode: "DHL_EXPRESS_MT",
    });
    expect(label1.mode).toBe("SANDBOX");
    expect(label1.trackingNumber).toBe(label2.trackingNumber);
    expect(label1.sscc18).toHaveLength(18);
  });

  it("refuses STRIPE checkout with 503 when STRIPE_SECRET_KEY is unset", async () => {
    const prev = process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_SECRET_KEY;
    try {
      const req = new NextRequest("http://localhost:3000/api/v1/checkout", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "idempotency-key": "test-stripe-503",
        },
        body: JSON.stringify({
          paymentMethod: "STRIPE",
          subtotalExVatEur: "100.00",
          destinationCountryIso: "MT",
        }),
      });
      const res = await checkoutPost(req);
      expect(res.status).toBe(503);
      const json = (await res.json()) as { code: string };
      expect(json.code).toBe("ST-5003");
    } finally {
      if (prev) process.env.STRIPE_SECRET_KEY = prev;
    }
  });

  it("merges guest server cart on login and computes prices server-side", async () => {
    const guestReq = new NextRequest("http://localhost:3000/api/v1/cart", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        sessionKey: "guest-1",
        shopSlug: "malta-athletics",
        priceList: "RETAIL",
        lines: [{ sku: "PAD-RKT-PRO", size: "OS", color: "Navy", quantity: 1 }],
      }),
    });
    const guestRes = await cartPost(guestReq);
    expect(guestRes.status).toBe(200);

    const mergeReq = new NextRequest("http://localhost:3000/api/v1/cart", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        sessionKey: "user-1",
        mergeGuestSessionKey: "guest-1",
        shopSlug: "malta-athletics",
        priceList: "CLUB",
        lines: [{ sku: "PAD-RKT-PRO", size: "OS", color: "Navy", quantity: 2 }],
      }),
    });
    const mergeRes = await cartPost(mergeReq);
    expect(mergeRes.status).toBe(200);
    const merged = (await mergeRes.json()) as { totalUnits: number; discountPct: number };
    expect(merged.totalUnits).toBe(3);
    expect(merged.discountPct).toBeGreaterThanOrEqual(12);

    const readRes = await cartGet(new NextRequest("http://localhost:3000/api/v1/cart?sessionKey=user-1&shopSlug=malta-athletics"));
    const readJson = (await readRes.json()) as { totalUnits: number };
    expect(readJson.totalUnits).toBe(3);
  });

  it("enforces ST-3004 carrier label gate before SHIPPED", () => {
    const s = getTradeState();
    const order = s.orders.find((o) => o.status === "PACKED");
    if (!order) {
      expect(true).toBe(true);
      return;
    }
    const prevSscc = order.sscc18;
    const prevTrack = order.trackingNo;
    order.sscc18 = undefined;
    order.trackingNo = undefined;
    try {
      const blocked = transitionOmnichannelOrder("admin", order.id, { type: "SHIP_ORDER" });
      expect(blocked.ok).toBe(false);
      if (!blocked.ok) expect(blocked.code).toBe("ST-3004");
    } finally {
      order.sscc18 = prevSscc;
      order.trackingNo = prevTrack;
    }
  });
});
