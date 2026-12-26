import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import {
  evaluatePromotions,
  issueGiftCard,
  redeemGiftCard,
  refundToGiftCard,
  type PromotionRule,
} from "@/lib/domain/promotionsGiftCards";
import {
  computeBundleAvailability,
  expandBundleOrderToComponentLines,
  matchWaitlistForReplenishment,
  resolveCollectionSkus,
  type BackInStockSubscription,
  type ProductBundleKit,
  type ProductCollection,
} from "@/lib/domain/collectionsBundles";
import {
  quoteB2bPriceListLine,
  type B2bPriceList,
} from "@/lib/domain/b2bPriceListsSeasons";
import {
  buildPosZReadSummary,
  cartonizeOrderLines,
  recommendPutawayBin,
} from "@/lib/domain/posAndCartonization";
import {
  computeTrialBalance,
  evaluateThreeWayMatch,
  exportJournalsToAccountingCsv,
  postBalancedJournalEntry,
  type JournalEntry,
} from "@/lib/domain/accountingThreeWayMatch";
import {
  createTenantApiKey,
  signWebhookPayload,
  verifyWebhookSignature,
} from "@/lib/domain/customerPortalWebhooks";
import { Money } from "@/lib/domain/money";

describe("Shopify-Parity Pure Domain Engines (TDD)", () => {
  const promoRules: PromotionRule[] = [
    {
      id: "PR-1",
      code: "MALTA10",
      title: "10% Off Malta Launch",
      kind: "PERCENTAGE",
      valuePct: 10,
      minSubtotalEur: "50.00",
      stackable: true,
      maxUses: 100,
      usedCount: 0,
      startsAtUtc: "2026-01-01T00:00:00.000Z",
      expiresAtUtc: "2028-12-31T23:59:59.000Z",
      active: true,
    },
    {
      id: "PR-2",
      code: "EXPIRED20",
      title: "Expired Promo",
      kind: "PERCENTAGE",
      valuePct: 20,
      minSubtotalEur: "0.00",
      stackable: false,
      maxUses: 50,
      usedCount: 0,
      startsAtUtc: "2024-01-01T00:00:00.000Z",
      expiresAtUtc: "2024-12-31T23:59:59.000Z",
      active: true,
    },
    {
      id: "PR-3",
      code: "FREESHIP150",
      title: "Free shipping over EUR 150",
      kind: "FREE_SHIPPING",
      minSubtotalEur: "150.00",
      stackable: true,
      maxUses: 100,
      usedCount: 0,
      startsAtUtc: "2026-01-01T00:00:00.000Z",
      expiresAtUtc: "2028-12-31T23:59:59.000Z",
      active: true,
    },
  ];

  it("evaluates percentage and free-shipping promotions and rejects expired codes with ST-3011", () => {
    const res = evaluatePromotions({
      lines: [{ sku: "RUN-CARB-01", quantity: 2, unitPriceEur: "100.00" }],
      channel: "B2C_WEB",
      shippingEur: "12.00",
      promoCodes: ["MALTA10", "FREESHIP150"],
      rules: promoRules,
      nowIsoUtc: "2026-12-26T08:00:00.000Z",
    });
    expect(res.discountExVatEur).toBe("20.00");
    expect(res.adjustedSubtotalExVatEur).toBe("180.00");
    expect(res.adjustedShippingEur).toBe("0.00");
    expect(res.appliedCodes).toEqual(["MALTA10", "FREESHIP150"]);

    expect(() =>
      evaluatePromotions({
        lines: [{ sku: "RUN-CARB-01", quantity: 1, unitPriceEur: "100.00" }],
        channel: "B2C_WEB",
        shippingEur: "12.00",
        promoCodes: ["EXPIRED20"],
        rules: promoRules,
        nowIsoUtc: "2026-12-26T08:00:00.000Z",
      }),
    ).toThrow(/ST-3011/);
  });

  it("property: gift card balance conservation and over-redemption ST-3012", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1000, max: 50000 }),
        fc.integer({ min: 100, max: 900 }),
        fc.integer({ min: 50, max: 500 }),
        (initCents, redeemCents, refundCents) => {
          const card = issueGiftCard({
            code: "GC-TEST-1",
            initialBalanceEur: (initCents / 100).toFixed(2),
            issuedToEmail: "buyer@example.com",
            source: "PURCHASED",
          });
          const afterRedeem = redeemGiftCard(card, (redeemCents / 100).toFixed(2), "ORD-1");
          const afterRefund = refundToGiftCard(afterRedeem, (refundCents / 100).toFixed(2), "RMA-1");
          const expected = ((initCents - redeemCents + refundCents) / 100).toFixed(2);
          expect(afterRefund.remainingBalanceEur).toBe(expected);
        },
      ),
    );

    const small = issueGiftCard({
      code: "GC-SMALL",
      initialBalanceEur: "25.00",
      issuedToEmail: "buyer@example.com",
      source: "RMA_STORE_CREDIT",
    });
    expect(() => redeemGiftCard(small, "30.00", "ORD-OVER")).toThrow(/ST-3012/);
  });

  it("property: bundle BOM price allocation conserves exact cents and resolves collections/waitlist", () => {
    const bundle: ProductBundleKit = {
      bundleSku: "BND-PADEL-STARTER",
      title: "Padel Starter Bundle",
      bundlePriceExVatEur: "179.00",
      components: [
        { sku: "PAD-CTRL-11", size: "OS", color: "Cobalt", qtyPerBundle: 1 },
        { sku: "APP-COMP-07", size: "M", color: "Navy", qtyPerBundle: 1 },
      ],
    };
    const inv = [
      { sku: "PAD-CTRL-11", size: "OS", color: "Cobalt", available: 12, unitLandedCostEur: "54.00", msrpExVatEur: "159.00" },
      { sku: "APP-COMP-07", size: "M", color: "Navy", available: 5, unitLandedCostEur: "14.50", msrpExVatEur: "49.00" },
    ];
    const avail = computeBundleAvailability(bundle, inv);
    expect(avail.availableBundles).toBe(5);
    expect(avail.limitingComponentSku).toBe("APP-COMP-07");

    fc.assert(
      fc.property(fc.integer({ min: 1, max: 5 }), (qty) => {
        const expanded = expandBundleOrderToComponentLines(bundle, qty, inv);
        const sumAllocated = expanded.reduce((acc, l) => acc.add(Money.parse(l.lineTotalExVatEur)), Money.zero("EUR"));
        const expected = Money.parse(bundle.bundlePriceExVatEur).mulInt(qty);
        expect(sumAllocated.units).toBe(expected.units);
      }),
    );

    const col: ProductCollection = {
      slug: "padel-tour",
      title: "Padel Tour",
      seoDescription: "Padel rackets",
      mode: "SMART_CATEGORY",
      matchCategories: ["Padel"],
      featured: true,
    };
    expect(resolveCollectionSkus(col, [{ sku: "PAD-CTRL-11", category: "Padel" }, { sku: "RUN-CARB-01", category: "Footwear" }])).toEqual(["PAD-CTRL-11"]);

    const subs: BackInStockSubscription[] = [
      { id: "BIS-1", email: "a@example.com", sku: "RUN-CARB-01", size: "EU 41", color: "Harbor Teal", shopSlug: "malta-athletics", status: "WAITING", createdAtUtc: "2026-12-20T00:00:00.000Z" },
    ];
    const notified = matchWaitlistForReplenishment(subs, "RUN-CARB-01", "EU 41", "Harbor Teal", 10);
    expect(notified.length).toBe(1);
    expect(notified[0].status).toBe("NOTIFIED");
  });

  it("quotes B2B price-list volume breaks and blocks margin floor breach with ST-2003", () => {
    const pl: B2bPriceList = {
      id: "PL-VIP-CLUB",
      name: "VIP Club Contract",
      currency: "EUR",
      assignedAccountCodes: ["CLB-MT-05"],
      tierBreaks: [
        { minQty: 1, discountOffWholesalePct: 0 },
        { minQty: 12, discountOffWholesalePct: 10 },
        { minQty: 48, discountOffWholesalePct: 60 },
      ],
      hardMarginFloorPct: 18,
    };
    const q12 = quoteB2bPriceListLine({ priceList: pl, wholesaleListEur: "100.00", unitLandedCostEur: "58.00", quantity: 12 });
    expect(q12.appliedDiscountPct).toBe(10);
    expect(q12.unitNetPriceEur).toBe("90.00");

    expect(() =>
      quoteB2bPriceListLine({ priceList: pl, wholesaleListEur: "100.00", unitLandedCostEur: "58.00", quantity: 48 }),
    ).toThrow(/ST-2003/);
  });

  it("property: 3D cartonization conserves total units and segregates hazmat into CARTON-ADR-HZ", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 10 }), fc.integer({ min: 1, max: 10 }), (shoeQty, hzQty) => {
        const plan = cartonizeOrderLines([
          { sku: "RUN-CARB-01", quantity: shoeQty, unitVolumeLiters: 4, unitWeightKg: 0.8, isHazmat: false },
          { sku: "CYC-CO2-16", quantity: hzQty, unitVolumeLiters: 3, unitWeightKg: 0.9, isHazmat: true },
        ]);
        const packedUnits = plan.cartons.reduce((s, c) => s + c.items.reduce((a, i) => a + i.quantity, 0), 0);
        expect(packedUnits).toBe(shoeQty + hzQty);
        for (const c of plan.cartons) {
          if (c.containsHazmat) {
            expect(c.cartonCode).toBe("CARTON-ADR-HZ");
            expect(c.surfaceOnly).toBe(true);
            expect(c.items.every((i) => i.isHazmat)).toBe(true);
          }
        }
      }),
    );

    expect(recommendPutawayBin({ workflowType: "HAZMAT_PRESSURIZED_LIION", abcZone: "C", locationId: "LOC-HAL-FAR" })).toBe("HF-HZ-01");
    expect(recommendPutawayBin({ workflowType: "FEFO_EXPIRY_NUTRITION", abcZone: "A", locationId: "LOC-HAL-FAR" })).toBe("HF-FEFO-01");

    const zRead = buildPosZReadSummary("POS-SLIEMA-01", [
      { id: "POS-1", orderId: "O1", totalIncVatEur: "118.00", vatEur: "18.00", tenderType: "POS_SANDBOX_TENDER", itemCount: 1, createdAtUtc: "2026-12-26T08:00:00.000Z" },
      { id: "POS-2", orderId: "O2", totalIncVatEur: "59.00", vatEur: "9.00", tenderType: "GIFT_CARD_STORE_CREDIT", itemCount: 1, createdAtUtc: "2026-12-26T08:05:00.000Z" },
    ]);
    expect(zRead.grossSalesEur).toBe("177.00");
    expect(zRead.vatCollectedEur).toBe("27.00");
  });

  it("property: double-entry journal enforces debits === credits (ST-3013) and 3-way AP match (ST-3014)", () => {
    const journals: JournalEntry[] = [];
    fc.assert(
      fc.property(fc.integer({ min: 100, max: 100000 }), (cents) => {
        const amt = (cents / 100).toFixed(2);
        const entry = postBalancedJournalEntry({
          referenceId: `REF-${cents}`,
          description: "Balanced test entry",
          actorRole: "admin",
          lines: [
            { accountCode: "1010", debitEur: amt, creditEur: "0.00" },
            { accountCode: "4000", debitEur: "0.00", creditEur: amt },
          ],
        });
        expect(entry.totalDebitsEur).toBe(entry.totalCreditsEur);
        journals.push(entry);
      }),
    );

    const tb = computeTrialBalance(journals);
    expect(tb.balanced).toBe(true);
    expect(tb.grandTotalDebitsEur).toBe(tb.grandTotalCreditsEur);
    expect(exportJournalsToAccountingCsv(journals)).toContain("journalId,referenceId,accountCode");

    expect(() =>
      postBalancedJournalEntry({
        referenceId: "BAD-UNBAL",
        description: "Unbalanced",
        actorRole: "admin",
        lines: [
          { accountCode: "1010", debitEur: "100.00", creditEur: "0.00" },
          { accountCode: "4000", debitEur: "0.00", creditEur: "99.00" },
        ],
      }),
    ).toThrow(/ST-3013/);

    const okMatch = evaluateThreeWayMatch({
      poId: "PO-1",
      grnId: "GRN-1",
      supplierInvoiceNo: "SINV-100",
      orderedQty: 50,
      receivedGoodQty: 48,
      poUnitEur: "40.00",
      billedQty: 48,
      billedUnitEur: "40.40",
    });
    expect(okMatch.status).toBe("APPROVED_FOR_PAYMENT");

    expect(() =>
      evaluateThreeWayMatch({
        poId: "PO-1",
        grnId: "GRN-1",
        supplierInvoiceNo: "SINV-OVER",
        orderedQty: 50,
        receivedGoodQty: 48,
        poUnitEur: "40.00",
        billedQty: 50,
        billedUnitEur: "40.00",
      }),
    ).toThrow(/ST-3014/);
  });

  it("creates SHA-256 hashed API keys and verifies HMAC-SHA256 webhook signatures", () => {
    const key = createTenantApiKey("valletta-imports", "ERP Sync Key", ["orders:read"]);
    expect(key.oneTimeToken.startsWith("st_live_")).toBe(true);
    expect(key.record.tokenHashSha256).not.toBe(key.oneTimeToken);

    const payload = JSON.stringify({ event: "order.created", id: "OMN-1" });
    const sig = signWebhookPayload(payload, "test-secret-123");
    expect(verifyWebhookSignature(payload, sig, "test-secret-123")).toBe(true);
    expect(verifyWebhookSignature(payload, "sha256=tampered", "test-secret-123")).toBe(false);
  });
});
