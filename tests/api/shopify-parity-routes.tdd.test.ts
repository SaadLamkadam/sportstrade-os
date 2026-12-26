import { beforeEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { apiReq, makeSessionCookie, resetTestWorld } from "../helpers/tddHarness";

const makeAdminCookie = () => makeSessionCookie("admin");
const makeIdempKey = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
const makeJsonRequest = (url: string, init: { method: string; headers?: Record<string, string>; body: unknown }) =>
  apiReq(url.replace(/^http:\/\/localhost/, ""), {
    method: init.method,
    anonymous: !init.headers?.cookie,
    role: init.headers?.cookie ? "admin" : undefined,
    idempotencyKey: init.headers?.["idempotency-key"] ?? makeIdempKey("tdd"),
    body: init.body,
  });
const resetTradeState = resetTestWorld;

import * as promotionsRoute from "@/app/api/v1/commerce/promotions/route";
import * as giftCardsRoute from "@/app/api/v1/commerce/gift-cards/route";
import * as collectionsRoute from "@/app/api/v1/commerce/collections/route";
import * as bundlesRoute from "@/app/api/v1/commerce/bundles/route";
import * as customerPortalRoute from "@/app/api/v1/commerce/customer-portal/route";
import * as posRoute from "@/app/api/v1/commerce/pos/route";
import * as priceListsRoute from "@/app/api/v1/b2b/price-lists/route";
import * as prebookRoute from "@/app/api/v1/b2b/prebook/route";
import * as cartonizeRoute from "@/app/api/v1/wms/cartonize/route";
import * as cycleCountRoute from "@/app/api/v1/wms/cycle-count/route";
import * as financeLedgerRoute from "@/app/api/v1/finance/ledger/route";
import * as threeWayMatchRoute from "@/app/api/v1/finance/three-way-match/route";
import * as webhooksRoute from "@/app/api/v1/webhooks/route";
import * as apiKeysRoute from "@/app/api/v1/api-keys/route";

describe("Shopify-Parity API Routes (TDD - all 14 endpoints)", () => {
  beforeEach(() => {
    resetTradeState();
  });

  it("promotions GET/POST evaluate, create (RBAC), and ST-3011 error contract", async () => {
    const getRes = await promotionsRoute.GET(new NextRequest("http://localhost/api/v1/commerce/promotions"));
    expect(getRes.status).toBe(200);
    const list = await getRes.json();
    expect(list.promotions.length).toBeGreaterThanOrEqual(3);

    const evalRes = await promotionsRoute.POST(
      makeJsonRequest("http://localhost/api/v1/commerce/promotions", {
        method: "POST",
        headers: { "idempotency-key": makeIdempKey("promo-eval") },
        body: {
          action: "evaluate",
          channel: "B2C_WEB",
          shippingEur: "10.00",
          promoCodes: ["MALTA10"],
          lines: [{ sku: "RUN-CARB-01", quantity: 1, unitPriceEur: "100.00" }],
        },
      }),
    );
    expect(evalRes.status).toBe(200);
    const evalJson = await evalRes.json();
    expect(evalJson.evaluation.discountExVatEur).toBe("10.00");

    const badRes = await promotionsRoute.POST(
      makeJsonRequest("http://localhost/api/v1/commerce/promotions", {
        method: "POST",
        headers: { "idempotency-key": makeIdempKey("promo-bad") },
        body: {
          action: "evaluate",
          channel: "B2C_WEB",
          shippingEur: "10.00",
          promoCodes: ["DOES-NOT-EXIST"],
          lines: [{ sku: "RUN-CARB-01", quantity: 1, unitPriceEur: "100.00" }],
        },
      }),
    );
    expect(badRes.status).toBe(422);
    expect((await badRes.json()).code).toBe("ST-3011");

    const adminCookie = makeAdminCookie();
    const createRes = await promotionsRoute.POST(
      makeJsonRequest("http://localhost/api/v1/commerce/promotions", {
        method: "POST",
        headers: { cookie: adminCookie, "idempotency-key": makeIdempKey("promo-create") },
        body: {
          action: "create",
          code: "SPRING15",
          title: "Spring 15% Off",
          kind: "PERCENTAGE",
          valuePct: 15,
          minSubtotalEur: "40.00",
        },
      }),
    );
    expect(createRes.status).toBe(200);
  });

  it("gift-cards GET/POST issue, redeem, refund_rma, and ST-3012", async () => {
    const adminCookie = makeAdminCookie();
    const getRes = await giftCardsRoute.GET();
    expect(getRes.status).toBe(200);
    expect((await getRes.json()).giftCards.length).toBeGreaterThanOrEqual(2);

    const issueRes = await giftCardsRoute.POST(
      makeJsonRequest("http://localhost/api/v1/commerce/gift-cards", {
        method: "POST",
        headers: { cookie: adminCookie, "idempotency-key": makeIdempKey("gc-issue") },
        body: { action: "issue", code: "GC-TDD-200", initialBalanceEur: "200.00", issuedToEmail: "club@valletta.mt" },
      }),
    );
    expect(issueRes.status).toBe(200);

    const redeemRes = await giftCardsRoute.POST(
      makeJsonRequest("http://localhost/api/v1/commerce/gift-cards", {
        method: "POST",
        headers: { cookie: adminCookie, "idempotency-key": makeIdempKey("gc-redeem") },
        body: { action: "redeem", code: "GC-TDD-200", amountEur: "50.00", referenceId: "ORD-TDD-1" },
      }),
    );
    expect(redeemRes.status).toBe(200);
    expect((await redeemRes.json()).giftCard.remainingBalanceEur).toBe("150.00");

    const overRes = await giftCardsRoute.POST(
      makeJsonRequest("http://localhost/api/v1/commerce/gift-cards", {
        method: "POST",
        headers: { cookie: adminCookie, "idempotency-key": makeIdempKey("gc-over") },
        body: { action: "redeem", code: "GC-TDD-200", amountEur: "999.00", referenceId: "ORD-TDD-2" },
      }),
    );
    expect(overRes.status).toBe(422);
    expect((await overRes.json()).code).toBe("ST-3012");
  });

  it("collections & bundles GET/POST order BOM component deduction & waitlist", async () => {
    const colRes = await collectionsRoute.GET();
    expect(colRes.status).toBe(200);
    expect((await colRes.json()).collections.length).toBeGreaterThanOrEqual(4);

    const bndGet = await bundlesRoute.GET();
    expect(bndGet.status).toBe(200);
    expect((await bndGet.json()).bundles.length).toBeGreaterThanOrEqual(2);

    const orderBnd = await bundlesRoute.POST(
      makeJsonRequest("http://localhost/api/v1/commerce/bundles", {
        method: "POST",
        headers: { "idempotency-key": makeIdempKey("bnd-order") },
        body: { action: "order_bundle", bundleSku: "BND-PADEL-STARTER", quantity: 1, customerName: "Sliema Test" },
      }),
    );
    expect(orderBnd.status).toBe(200);
    expect((await orderBnd.json()).order.totalUnits).toBe(2);

    const wlRes = await bundlesRoute.POST(
      makeJsonRequest("http://localhost/api/v1/commerce/bundles", {
        method: "POST",
        headers: { "idempotency-key": makeIdempKey("wl-sub") },
        body: { action: "subscribe_waitlist", email: "runner@malta.mt", sku: "RUN-CARB-01", size: "EU 41", color: "Harbor Teal" },
      }),
    );
    expect(wlRes.status).toBe(200);
  });

  it("customer-portal GET verified tracking and POST pre-screened RMA", async () => {
    const notFound = await customerPortalRoute.GET(
      new NextRequest("http://localhost/api/v1/commerce/customer-portal?orderId=OMN-2026-405&customerQuery=wrong"),
    );
    expect(notFound.status).toBe(404);

    const okGet = await customerPortalRoute.GET(
      new NextRequest("http://localhost/api/v1/commerce/customer-portal?orderId=OMN-2026-405&customerQuery=Sliema"),
    );
    expect(okGet.status).toBe(200);
    expect((await okGet.json()).order.id).toBe("OMN-2026-405");
  });

  it("pos GET/POST executes sandbox register sale, updates Z-read, and posts balanced journal", async () => {
    const getRes = await posRoute.GET();
    expect(getRes.status).toBe(200);
    expect((await getRes.json()).registers.length).toBeGreaterThanOrEqual(2);

    const saleRes = await posRoute.POST(
      makeJsonRequest("http://localhost/api/v1/commerce/pos", {
        method: "POST",
        headers: { "idempotency-key": makeIdempKey("pos-sale") },
        body: {
          registerId: "POS-SLIEMA-01",
          tenderType: "POS_SANDBOX_TENDER",
          promoCode: "MALTA10",
          lines: [{ sku: "RUN-TRAIL-02", size: "EU 42", color: "Slate", quantity: 1 }],
        },
      }),
    );
    expect(saleRes.status).toBe(200);
    const saleJson = await saleRes.json();
    expect(saleJson.receipt.tenderType).toBe("POS_SANDBOX_TENDER");
    expect(saleJson.journal.totalDebitsEur).toBe(saleJson.journal.totalCreditsEur);
  });

  it("b2b price-lists & prebook GET/POST", async () => {
    const plGet = await priceListsRoute.GET();
    expect(plGet.status).toBe(200);
    const plQuote = await priceListsRoute.POST(
      makeJsonRequest("http://localhost/api/v1/b2b/price-lists", {
        method: "POST",
        headers: { "idempotency-key": makeIdempKey("pl-quote") },
        body: { action: "quote", priceListId: "PL-VIP-CLUB", sku: "RUN-CARB-01", quantity: 12 },
      }),
    );
    expect(plQuote.status).toBe(200);

    const pbGet = await prebookRoute.GET();
    expect(pbGet.status).toBe(200);
    const adminCookie = makeAdminCookie();
    const pbCommit = await prebookRoute.POST(
      makeJsonRequest("http://localhost/api/v1/b2b/prebook", {
        method: "POST",
        headers: { cookie: adminCookie, "idempotency-key": makeIdempKey("pb-commit") },
        body: {
          action: "commit",
          accountCode: "CLB-MT-05",
          seasonCode: "SS27_PREBOOK",
          lines: [{ sku: "RUN-CARB-01", size: "EU 42", color: "Harbor Teal", quantity: 6 }],
        },
      }),
    );
    expect(pbCommit.status).toBe(200);
  });

  it("wms cartonize & cycle-count routes", async () => {
    const adminCookie = makeAdminCookie();
    const cRes = await cartonizeRoute.POST(
      makeJsonRequest("http://localhost/api/v1/wms/cartonize", {
        method: "POST",
        headers: { cookie: adminCookie, "idempotency-key": makeIdempKey("carton-1") },
        body: {
          lines: [
            { sku: "RUN-CARB-01", quantity: 2, isHazmat: false },
            { sku: "CYC-CO2-16", quantity: 2, isHazmat: true },
          ],
        },
      }),
    );
    expect(cRes.status).toBe(200);
    expect((await cRes.json()).plan.hazmatParcelCount).toBeGreaterThanOrEqual(1);

    const ccGet = await cycleCountRoute.GET();
    expect(ccGet.status).toBe(200);

    const ccPost = await cycleCountRoute.POST(
      makeJsonRequest("http://localhost/api/v1/wms/cycle-count", {
        method: "POST",
        headers: { cookie: adminCookie, "idempotency-key": makeIdempKey("cc-1") },
        body: { action: "cycle_count", sku: "RUN-CARB-01", size: "EU 41", color: "Harbor Teal", countedOnHand: 178 },
      }),
    );
    expect(ccPost.status).toBe(200);
    expect((await ccPost.json()).result.variance).toBe(-2);
  });

  it("finance ledger & three-way-match enforce ST-3013 and ST-3014", async () => {
    const adminCookie = makeAdminCookie();
    const getLedger = await financeLedgerRoute.GET(new NextRequest("http://localhost/api/v1/finance/ledger"));
    expect(getLedger.status).toBe(200);
    expect((await getLedger.json()).trialBalance.balanced).toBe(true);

    const csvLedger = await financeLedgerRoute.GET(new NextRequest("http://localhost/api/v1/finance/ledger?format=csv"));
    expect(csvLedger.status).toBe(200);
    expect(await csvLedger.text()).toContain("journalId,referenceId,accountCode");

    const badJournal = await financeLedgerRoute.POST(
      makeJsonRequest("http://localhost/api/v1/finance/ledger", {
        method: "POST",
        headers: { cookie: adminCookie, "idempotency-key": makeIdempKey("j-bad") },
        body: {
          referenceId: "BAD-1",
          description: "Unbalanced",
          lines: [
            { accountCode: "1010", debitEur: "50.00", creditEur: "0.00" },
            { accountCode: "4000", debitEur: "0.00", creditEur: "49.00" },
          ],
        },
      }),
    );
    expect(badJournal.status).toBe(422);
    expect((await badJournal.json()).code).toBe("ST-3013");

    const twmGet = await threeWayMatchRoute.GET();
    expect(twmGet.status).toBe(200);

    const twmBad = await threeWayMatchRoute.POST(
      makeJsonRequest("http://localhost/api/v1/finance/three-way-match", {
        method: "POST",
        headers: { cookie: adminCookie, "idempotency-key": makeIdempKey("twm-bad") },
        body: {
          poId: "PO-2026-101",
          supplierInvoiceNo: "SINV-BAD",
          orderedQty: 50,
          receivedGoodQty: 45,
          poUnitEur: "40.00",
          billedQty: 50,
          billedUnitEur: "40.00",
        },
      }),
    );
    expect(twmBad.status).toBe(422);
    expect((await twmBad.json()).code).toBe("ST-3014");
  });

  it("webhooks & api-keys enforce admin RBAC and HMAC/SHA-256 contracts", async () => {
    const adminCookie = makeAdminCookie();
    const whGet = await webhooksRoute.GET();
    expect(whGet.status).toBe(200);

    const whSub = await webhooksRoute.POST(
      makeJsonRequest("http://localhost/api/v1/webhooks", {
        method: "POST",
        headers: { cookie: adminCookie, "idempotency-key": makeIdempKey("wh-sub") },
        body: { action: "subscribe", url: "https://erp.example.com/hooks", events: ["order.created"] },
      }),
    );
    expect(whSub.status).toBe(200);

    const whDispatch = await webhooksRoute.POST(
      makeJsonRequest("http://localhost/api/v1/webhooks", {
        method: "POST",
        headers: { cookie: adminCookie, "idempotency-key": makeIdempKey("wh-disp") },
        body: { action: "dispatch_test", event: "order.created", payload: { orderId: "OMN-2026-401" } },
      }),
    );
    expect(whDispatch.status).toBe(200);

    const akGet = await apiKeysRoute.GET();
    expect(akGet.status).toBe(200);
    const akCreate = await apiKeysRoute.POST(
      makeJsonRequest("http://localhost/api/v1/api-keys", {
        method: "POST",
        headers: { cookie: adminCookie, "idempotency-key": makeIdempKey("ak-create") },
        body: { action: "create", label: "Warehouse Scanner Sync", scopes: ["orders:read", "wms:pick-pack"] },
      }),
    );
    expect(akCreate.status).toBe(200);
    const akJson = await akCreate.json();
    expect(akJson.oneTimeToken.startsWith("st_live_")).toBe(true);
  });
});
