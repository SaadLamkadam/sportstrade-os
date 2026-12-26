import { describe, expect, it } from "vitest";
import {
  assertOptimisticVersion,
  createAndAdvanceTransfer,
  getErgonomicsExtensions,
  receiveBlindContainerGrn,
  recordSepaArPayment,
  resetErgonomicsExtensions,
  splitBackorderOrder,
  upsertSizeMatrixBatch,
} from "@/lib/store/ergonomicsOperations";
import { getTradeState } from "@/lib/store/tradeStore";
import { evaluateCreditExposure } from "@/lib/domain/b2bCreditPricing";
import { generateCreditNotePdfBytes } from "@/lib/oss/pdfDocuments";

describe("S-Tier Human Ergonomics & Physical Workflows", () => {
  it("enforces optimistic concurrency stateVersion (409 ST-4012)", () => {
    resetErgonomicsExtensions();
    const current = getErgonomicsExtensions().stateVersion;
    expect(() => assertOptimisticVersion(current)).not.toThrow();
    expect(() => assertOptimisticVersion(current + 99)).toThrow(/ST-4012/);
  });

  it("creates an entire 7-size footwear run atomically via size-run matrix", () => {
    const res = upsertSizeMatrixBatch("admin", {
      sku: "MATRIX-RUN-01",
      title: "Marathon Matrix Shoe",
      category: "Footwear",
      color: "Cobalt",
      warehouseBinPrefix: "HF-M01",
      abcZone: "A",
      msrpExVatEur: "159.00",
      sizeQuantities: [
        { size: "EU 39", quantity: 10 },
        { size: "EU 40", quantity: 20 },
        { size: "EU 41", quantity: 30 },
        { size: "EU 42", quantity: 40 },
        { size: "EU 43", quantity: 30 },
        { size: "EU 44", quantity: 20 },
        { size: "EU 45", quantity: 10 },
      ],
    });
    expect(res.createdCount).toBe(7);
    expect(res.totalUnitsAdded).toBe(160);
  });

  it("records blind container GRN variance and marks PO RECEIVED", () => {
    const grn = receiveBlindContainerGrn("buyer", {
      poId: "PO-MT-2026-101",
      containerNo: "MSCU8492014 [SYNTH]",
      hasFtaCertificate: true,
      countedLines: [
        { sku: "RUN-CARB-01", size: "EU 42", color: "Harbor Teal", countedGoodQty: 54, damagedQty: 2 },
        { sku: "FBL-MTC-05", size: "Size 5", color: "White/Amber", countedGoodQty: 96, damagedQty: 0 },
      ],
    });
    expect(grn.shortageTotal).toBe(8);
    expect(grn.damagedTotal).toBe(2);
    expect(grn.goodTotal).toBe(150);
    expect(grn.variancePct).toBeGreaterThan(0);
  });

  it("moves stock between locations via in-transit transfer orders", () => {
    const created = createAndAdvanceTransfer("warehouse", {
      action: "create",
      fromLocation: "LOC-HAL-FAR",
      toLocation: "LOC-SLIEMA-RET",
      sku: "RUN-CARB-01",
      size: "EU 42",
      color: "Harbor Teal",
      quantity: 5,
    });
    expect(created.status).toBe("IN_TRANSIT");
    const received = createAndAdvanceTransfer("warehouse", {
      action: "receive",
      transferId: created.id,
    });
    expect(received.status).toBe("RECEIVED");
  });

  it("allocates SEPA AR payment oldest-bucket-first and lifts RET-IT-02 credit hold", () => {
    const pay = recordSepaArPayment("admin", {
      accountCode: "RET-IT-02",
      amountEur: "4200.00",
      sepaReference: "SEPA-CAT-2026-009",
    });
    expect(pay.liftedHold).toBe(true);
    expect(pay.newOverdue60dEur).toBe("0.00");
    const acc = getTradeState().retailers.find((r) => r.accountCode === "RET-IT-02")!;
    expect(evaluateCreditExposure(acc).onHold).toBe(false);
  });

  it("splits over-available demand into immediate confirmed order + linked backorder", () => {
    const split = splitBackorderOrder("admin", {
      sku: "TRI-WET-04",
      size: "L",
      color: "Deep Sea",
      requestedQty: 50,
      customerName: "Malta Tri Club",
    });
    expect(split.shipNowQty).toBeGreaterThan(0);
    expect(split.backorderQty).toBe(50 - split.shipNowQty);
    expect(split.immediateOrderId).toBeTruthy();
    expect(split.backorderId).toBeTruthy();
  });

  it("generates real PDF credit note bytes (%PDF-)", () => {
    const bytes = generateCreditNotePdfBytes({
      creditNoteNo: "CN-MT-2026-999",
      rmaId: "RMA-2026-800",
      orderId: "OMN-2026-406",
      sku: "FBL-MTC-05",
      size: "Size 5",
      color: "White/Amber",
      quantity: 1,
      grade: "GRADE_A_RESTOCK",
      unitRefundEur: "33.15",
      totalRefundEur: "33.15",
      issuedAtUtc: new Date().toISOString(),
    });
    expect(bytes.byteLength).toBeGreaterThan(1000);
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
  });
});
