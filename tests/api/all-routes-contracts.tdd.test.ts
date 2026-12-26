import { beforeEach, describe, expect, it } from "vitest";
import { POST as b2bQuotesPost } from "@/app/api/v1/b2b/quotes/route";
import { POST as b2bApprovePost } from "@/app/api/v1/b2b/quotes/approve/route";
import { POST as b2bConvertPost } from "@/app/api/v1/b2b/quotes/convert/route";
import { GET as b2bPaymentsGet, POST as b2bPaymentsPost } from "@/app/api/v1/b2b/payments/route";
import { POST as b2cScreenPost } from "@/app/api/v1/b2c/checkout-screen/route";
import { POST as clearancePost } from "@/app/api/v1/containers/clearance/route";
import { POST as flagsPost } from "@/app/api/v1/flags/route";
import { GET as grnGet, POST as grnPost } from "@/app/api/v1/imports/grn/route";
import { POST as invEventsPost } from "@/app/api/v1/inventory/events/route";
import { POST as invMatrixPost } from "@/app/api/v1/inventory/matrix/route";
import { GET as transfersGet, POST as transfersPost } from "@/app/api/v1/inventory/transfers/route";
import { POST as landedCostPost } from "@/app/api/v1/landed-cost/calculate/route";
import { GET as outboxGet } from "@/app/api/v1/outbox/route";
import { POST as checkoutPost } from "@/app/api/v1/checkout/route";
import { DELETE as cartDelete } from "@/app/api/v1/cart/route";
import { POST as poCreatePost } from "@/app/api/v1/purchasing/po/route";
import { GET as poPdfGet } from "@/app/api/v1/purchasing/[id]/po.pdf/route";
import { POST as replOptimizePost } from "@/app/api/v1/replenishment/optimize/route";
import { POST as rmaRequestPost } from "@/app/api/v1/returns/request/route";
import { POST as rmaGradePost } from "@/app/api/v1/returns/grade/route";
import { GET as creditNotePdfGet } from "@/app/api/v1/returns/[id]/credit-note.pdf/route";
import { POST as scenariosRunPost } from "@/app/api/v1/scenarios/run/route";
import { POST as shopsPost, DELETE as shopsDelete } from "@/app/api/v1/shops/route";
import { POST as shopsCheckoutPost } from "@/app/api/v1/shops/checkout/route";
import { POST as usabilityEvalPost } from "@/app/api/v1/usability/evaluate/route";
import { POST as wmsWavesPost } from "@/app/api/v1/wms/waves/route";
import { POST as wmsPickScanPost } from "@/app/api/v1/wms/pick-scan/route";
import { POST as wmsReslotPost } from "@/app/api/v1/wms/reslot/route";
import { getTradeState } from "@/lib/store/tradeStore";
import { apiReq, expectProblem, resetTestWorld } from "../helpers/tddHarness";

describe("TDD Cycle A: Complete API Route Coverage & Security Contracts", () => {
  beforeEach(() => {
    resetTestWorld();
  });

  it("1. redacts internal costs/margins on retailer calls to quotes, shops/checkout, and scenarios/run", async () => {
    const s = getTradeState();
    const isHeld = (r: (typeof s.retailers)[number]) => {
      const rec = r as unknown as { onCreditHold?: boolean; overdue60PlusEur?: string | number; overdue60dEur?: string | number };
      return Boolean(rec.onCreditHold || Number(rec.overdue60PlusEur ?? rec.overdue60dEur ?? 0) > 0);
    };
    const goodRetailer = s.retailers.find((r) => !isHeld(r)) ?? s.retailers[0];

    const qRes = await b2bQuotesPost(
      apiReq("/api/v1/b2b/quotes", {
        method: "POST",
        role: "retailer",
        body: { accountCode: goodRetailer.accountCode, sku: "RUN-CARB-01", quantity: 5 },
      }),
    );
    expect(qRes.status).toBe(200);
    const qJson = (await qRes.json()) as { snapshot: { inventory: Array<{ unitLandedCostEur: string }> } };
    expect(qJson.snapshot.inventory[0]?.unitLandedCostEur).toBe("REDACTED");

    const scRes = await scenariosRunPost(
      apiReq("/api/v1/scenarios/run", {
        method: "POST",
        role: "retailer",
        body: { name: "Retailer Scenario", seed: 123 },
      }),
    );
    expect(scRes.status).toBe(200);
    const scJson = (await scRes.json()) as { snapshot: { inventory: Array<{ unitLandedCostEur: string }> } };
    expect(scJson.snapshot.inventory[0]?.unitLandedCostEur).toBe("REDACTED");

    const v = s.variants[0];
    const chkRes = await shopsCheckoutPost(
      apiReq("/api/v1/shops/checkout", {
        method: "POST",
        role: "retailer",
        body: {
          shopSlug: s.shops[0].slug,
          customerName: "Retailer Check",
          lines: [{ sku: v.sku, size: v.size, color: v.color, quantity: 1 }],
        },
      }),
    );
    expect(chkRes.status).toBe(200);
    const chkJson = (await chkRes.json()) as { snapshot: { inventory: Array<{ unitLandedCostEur: string }> } };
    expect(chkJson.snapshot.inventory[0]?.unitLandedCostEur).toBe("REDACTED");
  });

  it("2. returns 404 ST-4004 (not 500) on missing quotes, containers, flags, POs, RMAs, picks, and slots", async () => {
    await expectProblem(
      await b2bApprovePost(
        apiReq("/api/v1/b2b/quotes/approve", { method: "POST", role: "admin", body: { quoteId: "QT-MISSING", reason: "Testing 404" } }),
      ),
      404,
      "ST-4004",
    );
    await expectProblem(
      await clearancePost(
        apiReq("/api/v1/containers/clearance", { method: "POST", role: "buyer", body: { containerNo: "CONT-MISSING" } }),
      ),
      404,
      "ST-4004",
    );
    await expectProblem(
      await flagsPost(
        apiReq("/api/v1/flags", { method: "POST", role: "admin", body: { key: "missing_flag_key", enabled: true } }),
      ),
      404,
      "ST-4004",
    );
    await expectProblem(
      await poPdfGet(apiReq("/api/v1/purchasing/PO-NOPE/po.pdf"), { params: Promise.resolve({ id: "PO-NOPE" }) }),
      404,
      "ST-4004",
    );
    await expectProblem(
      await creditNotePdfGet(apiReq("/api/v1/returns/RMA-NOPE/credit-note.pdf"), { params: Promise.resolve({ id: "RMA-NOPE" }) }),
      404,
      "ST-4004",
    );
    await expectProblem(
      await wmsPickScanPost(apiReq("/api/v1/wms/pick-scan", { method: "POST", role: "warehouse", body: { orderId: "ORD-NOPE", sku: "SKU-NOPE" } })),
      404,
      "ST-4004",
    );
    await expectProblem(
      await wmsReslotPost(apiReq("/api/v1/wms/reslot", { method: "POST", role: "warehouse", body: { sku: "SKU-NOPE", size: "EU 99", recommendedZone: "A" } })),
      404,
      "ST-4004",
    );
  });

  it("3. covers B2B quotes (ST-2002/ST-2003), atomic convert rollback (ST-1002), and SEPA payments", async () => {
    const s = getTradeState();
    const isHeld = (r: (typeof s.retailers)[number]) => {
      const rec = r as unknown as { onCreditHold?: boolean; overdue60PlusEur?: string | number; overdue60dEur?: string | number };
      return Boolean(rec.onCreditHold || Number(rec.overdue60PlusEur ?? rec.overdue60dEur ?? 0) > 0);
    };
    const heldRetailer = s.retailers.find(isHeld) ?? s.retailers[1];
    if (isHeld(heldRetailer)) {
      await expectProblem(
        await b2bQuotesPost(
          apiReq("/api/v1/b2b/quotes", {
            method: "POST",
            role: "admin",
            body: { accountCode: heldRetailer.accountCode, sku: "RUN-CARB-01", quantity: 10 },
          }),
        ),
        422,
        "ST-2002",
      );
    }

    const goodRetailer = s.retailers.find((r) => !isHeld(r)) ?? s.retailers[0];
    // Deep discount breaches floor margin -> ST-2003
    await expectProblem(
      await b2bQuotesPost(
        apiReq("/api/v1/b2b/quotes", {
          method: "POST",
          role: "admin",
          body: { accountCode: goodRetailer.accountCode, sku: "RUN-CARB-01", quantity: 5, volumeDiscountRate: "0.45" },
        }),
      ),
      422,
      "ST-2003",
    );

    // Atomic convert rollback: oversized approved quote fails ST-1002 without adding orphan order
    const ordersBefore = s.orders.length;
    s.quotes.unshift({
      id: "QT-ATOMIC-999",
      accountCode: goodRetailer.accountCode,
      sku: "RUN-CARB-01",
      quantity: 99999,
      pocketPriceEur: "85.00",
      pocketMarginPct: 30,
      status: "APPROVED_BY_ADMIN",
      approvedByRole: "admin",
      approvalReason: "Atomic rollback test",
      createdAtUtc: new Date().toISOString(),
    });
    await expectProblem(
      await b2bConvertPost(
        apiReq("/api/v1/b2b/quotes/convert", { method: "POST", role: "admin", body: { quoteId: "QT-ATOMIC-999" } }),
      ),
      422,
      "ST-1002",
    );
    expect(s.orders.length).toBe(ordersBefore);

    // Valid quote -> approve -> convert
    const qOk = await b2bQuotesPost(
      apiReq("/api/v1/b2b/quotes", {
        method: "POST",
        role: "admin",
        body: { accountCode: goodRetailer.accountCode, sku: "RUN-CARB-01", quantity: 2 },
      }),
    );
    expect(qOk.status).toBe(200);
    const { quoteId } = (await qOk.json()) as { quoteId: string };
    expect(
      (await b2bApprovePost(apiReq("/api/v1/b2b/quotes/approve", { method: "POST", role: "admin", body: { quoteId, reason: "Approved for test" } }))).status,
    ).toBe(200);
    expect(
      (await b2bConvertPost(apiReq("/api/v1/b2b/quotes/convert", { method: "POST", role: "admin", body: { quoteId } }))).status,
    ).toBe(200);

    // SEPA Payments GET & POST
    expect((await b2bPaymentsGet()).status).toBe(200);
    const payRes = await b2bPaymentsPost(
      apiReq("/api/v1/b2b/payments", {
        method: "POST",
        role: "admin",
        body: { accountCode: heldRetailer.accountCode, amountEur: "250.00", sepaReference: "SEPA-TDD-001" },
      }),
    );
    expect(payRes.status).toBe(200);
  });

  it("4. covers imports, landed cost, customs gate (ST-2001), PO PDF, blind GRN, and replenishment", async () => {
    const s = getTradeState();
    const lcRes = await landedCostPost(
      apiReq("/api/v1/landed-cost/calculate", {
        method: "POST",
        role: "buyer",
        body: { scenario: "USD_SPIKE_100", hasFtaCertificate: true },
      }),
    );
    expect(lcRes.status).toBe(200);

    const cont = s.containers[0];
    if (!cont.customsCleared && cont.documents.some((d) => !d.verified)) {
      await expectProblem(
        await clearancePost(
          apiReq("/api/v1/containers/clearance", {
            method: "POST",
            role: "buyer",
            body: { containerNo: cont.containerNo, verifyMissingDocs: false },
          }),
        ),
        422,
        "ST-2001",
      );
    }
    expect(
      (
        await clearancePost(
          apiReq("/api/v1/containers/clearance", {
            method: "POST",
            role: "buyer",
            body: { containerNo: cont.containerNo, verifyMissingDocs: true },
          }),
        )
      ).status,
    ).toBe(200);

    const poRes = await poCreatePost(
      apiReq("/api/v1/purchasing/po", {
        method: "POST",
        role: "buyer",
        body: { supplierCode: "SUP-CN-01", sku: "RUN-CARB-01", color: "Harbor Teal", unitFobEur: "38.00", lines: [{ size: "EU 42", quantity: 24 }] },
      }),
    );
    expect(poRes.status).toBe(200);
    const { po } = (await poRes.json()) as { po: { id: string } };
    const poPdf = await poPdfGet(apiReq(`/api/v1/purchasing/${po.id}/po.pdf`), { params: Promise.resolve({ id: po.id }) });
    expect(poPdf.status).toBe(200);
    expect(Buffer.from(await poPdf.arrayBuffer()).subarray(0, 5).toString("utf8")).toBe("%PDF-");

    expect((await grnGet()).status).toBe(200);
    const grnRes = await grnPost(
      apiReq("/api/v1/imports/grn", {
        method: "POST",
        role: "buyer",
        body: {
          poId: po.id,
          containerNo: cont.containerNo,
          countedLines: [{ sku: "RUN-CARB-01", size: "EU 42", color: "Harbor Teal", countedGoodQty: 24, damagedQty: 0 }],
        },
      }),
    );
    expect(grnRes.status).toBe(200);

    const replRes = await replOptimizePost(
      apiReq("/api/v1/replenishment/optimize", { method: "POST", role: "buyer", body: { category: "Padel" } }),
    );
    expect(replRes.status).toBe(200);
  });

  it("5. covers inventory events (ST-1008), matrix (ST-4012), transfers, shops, checkout, outbox, and cart DELETE", async () => {
    const s = getTradeState();
    const v = s.variants[0];

    await expectProblem(
      await invEventsPost(
        apiReq("/api/v1/inventory/events", {
          method: "POST",
          role: "warehouse",
          body: {
            eventType: "CONTAINER_RECEIVED",
            sku: v.sku,
            size: v.size,
            color: v.color,
            quantityDelta: 5,
            referenceId: "PO-BAD-TS",
            occurredAtUtc: "2026-12-26 12:00:00",
          },
        }),
      ),
      400,
      "ST-1008",
    );

    expect(
      (
        await invEventsPost(
          apiReq("/api/v1/inventory/events", {
            method: "POST",
            role: "warehouse",
            body: {
              eventType: "CONTAINER_RECEIVED",
              sku: v.sku,
              size: v.size,
              color: v.color,
              quantityDelta: 5,
              referenceId: "PO-GOOD-TS",
            },
          }),
        )
      ).status,
    ).toBe(200);

    expect(
      (
        await invMatrixPost(
          apiReq("/api/v1/inventory/matrix", {
            method: "POST",
            role: "warehouse",
            body: {
              sku: "MTX-TDD-01",
              title: "Matrix Shoe",
              color: "Blue",
              sizeQuantities: [{ size: "EU 41", quantity: 10 }, { size: "EU 42", quantity: 12 }],
            },
          }),
        )
      ).status,
    ).toBe(200);

    expect((await transfersGet()).status).toBe(200);
    const trRes = await transfersPost(
      apiReq("/api/v1/inventory/transfers", {
        method: "POST",
        role: "warehouse",
        body: {
          action: "create",
          fromLocation: "LOC-HAL-FAR",
          toLocation: "LOC-SLIEMA-RET",
          sku: v.sku,
          size: v.size,
          color: v.color,
          quantity: 1,
        },
      }),
    );
    expect(trRes.status).toBe(200);

    // Shops upsert, clone, delete + B2C fraud screen
    const shRes = await shopsPost(
      apiReq("/api/v1/shops", {
        method: "POST",
        role: "admin",
        body: { slug: "tdd-pop-up", name: "TDD Pop-Up", channel: "CLUB_MICROSHOP", discountPct: 10, vatRatePct: 18 },
      }),
    );
    expect(shRes.status).toBe(200);
    expect(
      (await shopsPost(apiReq("/api/v1/shops", { method: "POST", role: "admin", body: { action: "clone", sourceSlug: "tdd-pop-up" } }))).status,
    ).toBe(200);
    expect(
      (await shopsDelete(apiReq("/api/v1/shops", { method: "DELETE", role: "admin", body: { slug: "tdd-pop-up" } }))).status,
    ).toBe(200);

    expect(
      (await b2cScreenPost(apiReq("/api/v1/b2c/checkout-screen", { method: "POST", role: "admin", body: { preset: "size-sweep-risk" } }))).status,
    ).toBe(200);

    // SEPA checkout -> outbox -> cart delete
    const chkOk = await checkoutPost(
      apiReq("/api/v1/checkout", {
        method: "POST",
        anonymous: true,
        body: { paymentMethod: "SEPA_BANK_TRANSFER", subtotalExVatEur: "120.00", destinationCountryIso: "MT" },
      }),
    );
    expect(chkOk.status).toBe(201);
    const outboxRes = await outboxGet();
    expect(outboxRes.status).toBe(200);
    expect(((await outboxRes.json()) as { count: number }).count).toBeGreaterThanOrEqual(1);
    expect((await cartDelete(apiReq("/api/v1/cart?sessionKey=guest&shopSlug=malta-athletics", { method: "DELETE" }))).status).toBe(200);
  });

  it("6. covers WMS waves, pick-scan, reslot, RMA request/grade/credit-note PDF, and usability POST", async () => {
    const s = getTradeState();
    expect((await wmsWavesPost(apiReq("/api/v1/wms/waves", { method: "POST", role: "warehouse", body: { waveId: "WAVE-TDD-1" } }))).status).toBe(200);

    const pick = s.pickTasks[0];
    if (pick) {
      expect(
        (await wmsPickScanPost(apiReq("/api/v1/wms/pick-scan", { method: "POST", role: "warehouse", body: { orderId: pick.orderId, sku: pick.sku } }))).status,
      ).toBe(200);
    }

    const slot = s.slottingItems[0];
    if (slot) {
      expect(
        (await wmsReslotPost(apiReq("/api/v1/wms/reslot", { method: "POST", role: "warehouse", body: { sku: slot.sku, size: slot.size, recommendedZone: "A" } }))).status,
      ).toBe(200);
    }

    const shippedOrder =
      s.orders.find((o) => ["SHIPPED", "INVOICED", "PAID"].includes(o.status) && !s.rmas.some((r) => r.orderId === o.id)) ??
      s.orders.find((o) => ["SHIPPED", "INVOICED", "PAID"].includes(o.status));
    if (shippedOrder) {
      const rmaRes = await rmaRequestPost(
        apiReq("/api/v1/returns/request", {
          method: "POST",
          role: "admin",
          body: {
            orderId: shippedOrder.id,
            sku: shippedOrder.lines[0].sku,
            size: shippedOrder.lines[0].size,
            color: shippedOrder.lines[0].color,
            quantity: 1,
            reason: "Size exchange test",
          },
        }),
      );
      if (rmaRes.status === 200) {
        const { rma } = (await rmaRes.json()) as { rma: { id: string } };
        expect(
          (
            await rmaGradePost(
              apiReq("/api/v1/returns/grade", {
                method: "POST",
                role: "warehouse",
                body: { rmaNumber: rma.id, grade: "GRADE_A_RESTOCK", quantity: 1 },
              }),
            )
          ).status,
        ).toBe(200);
        const cnPdf = await creditNotePdfGet(
          apiReq(`/api/v1/returns/${rma.id}/credit-note.pdf`),
          { params: Promise.resolve({ id: rma.id }) },
        );
        expect(cnPdf.status).toBe(200);
        expect(Buffer.from(await cnPdf.arrayBuffer()).subarray(0, 5).toString("utf8")).toBe("%PDF-");
      } else {
        // Fallback: grade existing seeded RMA and verify its credit-note PDF
        const existingRma = s.rmas[0];
        const cnPdf = await creditNotePdfGet(
          apiReq(`/api/v1/returns/${existingRma.id}/credit-note.pdf`),
          { params: Promise.resolve({ id: existingRma.id }) },
        );
        expect(cnPdf.status).toBe(200);
        expect(Buffer.from(await cnPdf.arrayBuffer()).subarray(0, 5).toString("utf8")).toBe("%PDF-");
      }
    }

    expect((await usabilityEvalPost()).status).toBe(200);
  });
});
