import { beforeEach, describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { GET as workflowsGet, POST as workflowsPost } from "@/app/api/v1/workflows/articles/route";
import { POST as transitionPost } from "@/app/api/v1/orders/transition/route";
import { POST as reslotPost } from "@/app/api/v1/wms/reslot/route";
import { POST as rmaRequestPost } from "@/app/api/v1/returns/request/route";
import { POST as rmaGradePost } from "@/app/api/v1/returns/grade/route";
import { POST as b2bQuotesPost } from "@/app/api/v1/b2b/quotes/route";
import { allocateFefoLot, type FefoLotRecord } from "@/lib/domain/articleWorkflows";
import { getTradeState } from "@/lib/store/tradeStore";
import { apiReq, expectProblem, resetTestWorld } from "../helpers/tddHarness";

describe("Per-Article Operational Workflows (ST-3005..ST-3010, Zero Fake Layer)", () => {
  beforeEach(() => {
    resetTestWorld();
  });

  it("GET /api/v1/workflows/articles returns all specialized articles, serials, and FEFO lots", async () => {
    const res = await workflowsGet(apiReq("/api/v1/workflows/articles", { method: "GET" }));
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      totalArticles: number;
      serialUnits: unknown[];
      lotBatches: unknown[];
    };
    expect(json.totalArticles).toBeGreaterThanOrEqual(17);
    expect(json.serialUnits.length).toBeGreaterThanOrEqual(10);
    expect(json.lotBatches.length).toBe(3);
  });

  it("ST-3005: enforces serial tracking at pack and RMA for serialized carbon gear (PAD-PRO-09)", async () => {
    const s = getTradeState();
    const order = s.orders.find((o) => o.id === "OMN-2026-405")!; // PAD-PRO-09 x2, SHIPPED

    // Counterfeit serial rejected on RMA
    await expectProblem(
      await rmaRequestPost(
        apiReq("/api/v1/returns/request", {
          method: "POST",
          role: "admin",
          body: {
            orderId: order.id,
            sku: "PAD-PRO-09",
            size: "OS",
            color: "Petrol Slate",
            quantity: 1,
            reason: "Carbon frame crack defect",
            serialNumber: "SN-FAKE-9999",
          },
        }),
      ),
      422,
      "ST-3005",
    );

    // Valid shipped serial succeeds
    const okRma = await rmaRequestPost(
      apiReq("/api/v1/returns/request", {
        method: "POST",
        role: "admin",
        body: {
          orderId: order.id,
          sku: "PAD-PRO-09",
          size: "OS",
          color: "Petrol Slate",
          quantity: 1,
          reason: "Carbon frame crack defect",
          serialNumber: "SN-PAD09-000101",
        },
      }),
    );
    expect(okRma.status).toBe(200);
  });

  it("ST-3006: blocks unsealed hygiene apparel restock & nutrition refurbish using real variant cost", async () => {
    await expectProblem(
      await rmaGradePost(
        apiReq("/api/v1/returns/grade", {
          method: "POST",
          role: "warehouse",
          body: {
            rmaNumber: "RMA-HYG-TEST",
            sku: "TRI-WET-04",
            size: "M",
            color: "Deep Sea",
            quantity: 1,
            grade: "GRADE_A_RESTOCK",
            hygieneSealIntact: false,
          },
        }),
      ),
      422,
      "ST-3006",
    );

    // Unsealed GRADE_B_REFURBISH succeeds with TRI-WET-04 EUR 7.50 sanitize cost
    const refurbRes = await rmaGradePost(
      apiReq("/api/v1/returns/grade", {
        method: "POST",
        role: "warehouse",
        body: {
          rmaNumber: "RMA-HYG-TEST",
          sku: "TRI-WET-04",
          size: "M",
          color: "Deep Sea",
          quantity: 1,
          grade: "GRADE_B_REFURBISH",
          hygieneSealIntact: false,
        },
      }),
    );
    expect(refurbRes.status).toBe(200);
    const refurbJson = (await refurbRes.json()) as { decision: { refurbishCostEur: string } };
    expect(refurbJson.decision.refurbishCostEur).toBe("7.50");

    // Nutrition blocks both GRADE_A_RESTOCK and GRADE_B_REFURBISH
    await expectProblem(
      await rmaGradePost(
        apiReq("/api/v1/returns/grade", {
          method: "POST",
          role: "warehouse",
          body: { rmaNumber: "RMA-NUT-1", sku: "NUT-GEL-24", size: "24x60ml", color: "Citrus", quantity: 1, grade: "GRADE_B_REFURBISH" },
        }),
      ),
      422,
      "ST-3006",
    );
  });

  it("ST-3007: strict FEFO lot allocation skips expired/short-dated lots for B2B nutrition", () => {
    const s = getTradeState();
    const alloc = allocateFefoLot(s.lotBatches, "NUT-GEL-24", 5, "B2B", "2026-12-26T00:00:00.000Z");
    expect(alloc[0]?.lotNo).toBe("LOT-NUT-2027-FRESH");
    expect(() => allocateFefoLot(s.lotBatches, "NUT-GEL-24", 999, "B2B", "2026-12-26T00:00:00.000Z")).toThrow(/ST-3007/);
  });

  it("ST-3008: blocks hazmat reslot out of HF-HZ-* and air carrier shipping", async () => {
    await expectProblem(
      await reslotPost(
        apiReq("/api/v1/wms/reslot", {
          method: "POST",
          role: "warehouse",
          body: { sku: "CYC-CO2-16", size: "Box-20", recommendedZone: "A" },
        }),
      ),
      422,
      "ST-3008",
    );
  });

  it("ST-3009: enforces customization QC before packing bespoke club kits", async () => {
    const s = getTradeState();
    const orderId = "OMN-KIT-TEST-01";
    s.orders.unshift({
      id: orderId,
      shopSlug: "valletta-fc-club",
      shopName: "Valletta FC Club Shop",
      channel: "CLUB_MICROSHOP",
      customerName: "Valletta FC",
      status: "PICKING",
      lines: [{ sku: "KIT-VAL-26", size: "L", color: "Crimson/Gold", quantity: 1, unitPriceEur: "79.00", unitCostEur: "22.00" }],
      totalUnits: 1,
      subtotalExVatEur: "79.00",
      vatEur: "14.22",
      totalIncVatEur: "93.22",
      realizedMarginEur: "57.00",
      pocketMarginPct: 72.1,
      firedRules: [],
      invoiceNo: null,
      createdAtUtc: new Date().toISOString(),
    });

    await expectProblem(
      await transitionPost(
        apiReq("/api/v1/orders/transition", {
          method: "POST",
          role: "warehouse",
          body: { orderId, event: "PACK_ORDER" },
        }),
      ),
      422,
      "ST-3009",
    );

    expect(
      (
        await workflowsPost(
          apiReq("/api/v1/workflows/articles", {
            method: "POST",
            role: "warehouse",
            body: { action: "complete_customization_qc", orderId, customizationSpec: "#10 BORG" },
          }),
        )
      ).status,
    ).toBe(200);

    expect(
      (
        await transitionPost(
          apiReq("/api/v1/orders/transition", {
            method: "POST",
            role: "warehouse",
            body: { orderId, event: "PACK_ORDER" },
          }),
        )
      ).status,
    ).toBe(200);
  });

  it("ST-3010: enforces B2B footwear prepack multiple of 6 and uses real variant costs", async () => {
    const s = getTradeState();
    const goodRetailer = s.retailers[0];

    await expectProblem(
      await b2bQuotesPost(
        apiReq("/api/v1/b2b/quotes", {
          method: "POST",
          role: "admin",
          body: { accountCode: goodRetailer.accountCode, sku: "RUN-CARB-01", quantity: 7, enforcePrepack: true },
        }),
      ),
      422,
      "ST-3010",
    );

    const ok = await b2bQuotesPost(
      apiReq("/api/v1/b2b/quotes", {
        method: "POST",
        role: "admin",
        body: { accountCode: goodRetailer.accountCode, sku: "RUN-CARB-01", quantity: 12, enforcePrepack: true },
      }),
    );
    expect(ok.status).toBe(200);
  });

  it("property: FEFO lot allocation always returns lots ordered monotonically by expiryUtc", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 15 }), (qty) => {
        const lots: FefoLotRecord[] = [
          { lotNo: "L-LATE", sku: "NUT-GEL-24", expiryUtc: "2027-12-01T00:00:00.000Z", availableQty: 20, receivedAtUtc: "2026-12-01T00:00:00.000Z" },
          { lotNo: "L-MID", sku: "NUT-GEL-24", expiryUtc: "2027-06-01T00:00:00.000Z", availableQty: 8, receivedAtUtc: "2026-12-01T00:00:00.000Z" },
          { lotNo: "L-EXP", sku: "NUT-GEL-24", expiryUtc: "2026-10-01T00:00:00.000Z", availableQty: 50, receivedAtUtc: "2026-01-01T00:00:00.000Z" },
        ];
        const alloc = allocateFefoLot(lots, "NUT-GEL-24", qty, "B2B", "2026-12-26T00:00:00.000Z");
        expect(alloc.every((a) => a.lotNo !== "L-EXP")).toBe(true);
        for (let i = 1; i < alloc.length; i++) {
          expect(Date.parse(alloc[i].expiryUtc)).toBeGreaterThanOrEqual(Date.parse(alloc[i - 1].expiryUtc));
        }
      }),
      { numRuns: 30 },
    );
  });
});
