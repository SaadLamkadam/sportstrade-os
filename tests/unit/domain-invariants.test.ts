import { describe, expect, it } from "vitest";
import { Money, sumMoney } from "@/lib/domain/money";
import { assertUtcTimestamp } from "@/lib/domain/errors";
import { appendLedgerEvent, type LedgerEvent, type VariantKeyMeta } from "@/lib/domain/inventoryLedger";
import { calculateLandedCost } from "@/lib/domain/landedCost";
import { evaluateCreditExposure, computePriceWaterfall } from "@/lib/domain/b2bCreditPricing";
import { optimizeReplenishment, EU_SHOE_SIZE_CURVE } from "@/lib/domain/forecastReplenishment";
import { buildSerpentineWave, gradeReturnItem } from "@/lib/domain/wmsReturns";
import { screenB2CCheckout } from "@/lib/domain/b2cFraud";
import { appendAuditEntry, verifyAuditChain, type AuditEntry } from "@/lib/domain/auditObservabilityFlags";
import { assertRolePermission } from "@/lib/auth/rbac";

const sampleVariants: VariantKeyMeta[] = [
  {
    sku: "RUN-CARB-01",
    title: "Velocity Carbon Road Shoe",
    category: "Footwear",
    hsCode: "6404.11.00",
    size: "EU 42",
    color: "Harbor Teal",
    warehouseBin: "HF-A01-02",
    abcZone: "A",
    unitLandedCostEur: "58.40",
    msrpExVatEur: "149.00",
  },
];

describe("SportsTrade OS Core Invariants", () => {
  it("conserves Money exact total across weighted largest-remainder allocation", () => {
    const total = Money.parse("3850.00", "EUR");
    const shares = total.allocateByWeights([4.4, 3.3, 5.4, 1.7]);
    expect(sumMoney(shares).units).toBe(total.units);
  });

  it("rejects non-UTC timestamps and accepts explicit Z/UTC", () => {
    expect(assertUtcTimestamp("2026-12-23T12:00:00Z")).toBe("2026-12-23T12:00:00.000Z");
    expect(() => assertUtcTimestamp("2026-12-23T12:00:00+02:00")).toThrow(/ST-1008/);
  });

  it("enforces event-sourced ledger idempotency, conflict 409, and oversell prevention", () => {
    const events: LedgerEvent[] = [];
    appendLedgerEvent(sampleVariants, events, {
      idempotencyKey: "k-init-1",
      eventType: "CONTAINER_RECEIVED",
      sku: "RUN-CARB-01",
      size: "EU 42",
      color: "Harbor Teal",
      warehouseBin: "HF-A01-02",
      quantityDelta: 10,
      referenceId: "PO-1",
      actorRole: "warehouse",
    });

    const r1 = appendLedgerEvent(sampleVariants, events, {
      idempotencyKey: "k-res-1",
      eventType: "STOCK_RESERVED",
      sku: "RUN-CARB-01",
      size: "EU 42",
      color: "Harbor Teal",
      warehouseBin: "HF-A01-02",
      quantityDelta: 0,
      reservedDelta: 4,
      referenceId: "ORD-1",
      actorRole: "retailer",
    });
    expect(r1.replayed).toBe(false);
    expect(r1.projection.available).toBe(6);

    const r2 = appendLedgerEvent(sampleVariants, events, {
      idempotencyKey: "k-res-1",
      eventType: "STOCK_RESERVED",
      sku: "RUN-CARB-01",
      size: "EU 42",
      color: "Harbor Teal",
      warehouseBin: "HF-A01-02",
      quantityDelta: 0,
      reservedDelta: 4,
      referenceId: "ORD-1",
      actorRole: "retailer",
    });
    expect(r2.replayed).toBe(true);

    expect(() =>
      appendLedgerEvent(sampleVariants, events, {
        idempotencyKey: "k-res-1",
        eventType: "STOCK_RESERVED",
        sku: "RUN-CARB-01",
        size: "EU 42",
        color: "Harbor Teal",
        warehouseBin: "HF-A01-02",
        quantityDelta: 0,
        reservedDelta: 7,
        referenceId: "ORD-1",
        actorRole: "retailer",
      }),
    ).toThrow(/ST-1007/);

    expect(() =>
      appendLedgerEvent(sampleVariants, events, {
        idempotencyKey: "k-oversell",
        eventType: "STOCK_RESERVED",
        sku: "RUN-CARB-01",
        size: "EU 42",
        color: "Harbor Teal",
        warehouseBin: "HF-A01-02",
        quantityDelta: 0,
        reservedDelta: 99,
        referenceId: "ORD-2",
        actorRole: "retailer",
      }),
    ).toThrow(/ST-1002/);
  });

  it("computes Malta landed cost with conservation verified and zero duty under EUR.1 FTA", () => {
    const standard = calculateLandedCost({
      scenario: "BASE_EUR_USD_108",
      oceanFreightEur: "3850.00",
      marineInsuranceRate: "0.0065",
      maltaPortThcEur: "640.00",
      localHaulageHalFarEur: "420.00",
      lines: [
        { sku: "RUN-CARB-01", hsCode: "6404.11.00", quantity: 400, unitFobUsd: "42.00", cbmPerUnit: 0.011, hasFtaCertificate: false },
      ],
    });
    const fta = calculateLandedCost({
      scenario: "BASE_EUR_USD_108",
      oceanFreightEur: "3850.00",
      marineInsuranceRate: "0.0065",
      maltaPortThcEur: "640.00",
      localHaulageHalFarEur: "420.00",
      lines: [
        { sku: "RUN-CARB-01", hsCode: "6404.11.00", quantity: 400, unitFobUsd: "42.00", cbmPerUnit: 0.011, hasFtaCertificate: true },
      ],
    });
    expect(standard.conservationVerified).toBe(true);
    expect(Number(standard.totalDutyEur)).toBeGreaterThan(0);
    expect(Number(fta.totalDutyEur)).toBe(0);
  });

  it("triggers B2B credit hold on overdue 60d+ AR and detects margin floor breach", () => {
    const exp = evaluateCreditExposure({
      accountCode: "RET-TEST",
      name: "Test",
      country: "IT",
      creditLimitEur: "50000.00",
      arCurrentEur: "1000.00",
      ar1to30Eur: "0.00",
      ar31to60Eur: "0.00",
      ar61to90Eur: "500.00",
      ar90PlusEur: "0.00",
      pendingAllocationsEur: "0.00",
      paymentScore: 60,
    });
    expect(exp.onHold).toBe(true);

    const wf = computePriceWaterfall({
      msrpExVatEur: "149.00",
      wholesaleListEur: "96.00",
      unitLandedCostEur: "58.40",
      volumeDiscountRate: "0.25",
      earlySettlementRebateRate: "0.05",
      coopMarketingAllowanceRate: "0.05",
      freightSubsidyEur: "4.00",
    });
    expect(wf.guardrailStatus).toBe("HARD_FLOOR_REJECT");
  });

  it("normalizes EU shoe size curve to 1.0 and snaps replenishment PO to MOQ & pack multiple", () => {
    const sumWeights = Object.values(EU_SHOE_SIZE_CURVE).reduce((s, w) => s + w, 0);
    expect(Math.round(sumWeights * 1000)).toBe(1000);

    const opt = optimizeReplenishment({
      sku: "RUN-CARB-01",
      category: "Footwear",
      monthIndex0to11: 8,
      baseWeeklyDemandUnits: 85,
      dailyDemandStdDev: 4.5,
      leadTimeDays: 44,
      leadTimeStdDays: 5,
      serviceLevelZ: 1.65,
      currentAvailable: 50,
      inTransit: 0,
      moq: 300,
      cartonPackMultiple: 24,
      cbmPerUnit: 0.011,
    });
    expect(opt.snappedPoQty).toBeGreaterThanOrEqual(300);
    expect(opt.snappedPoQty % 24).toBe(0);
  });

  it("builds serpentine WMS pick waves and routes RMA returns correctly", () => {
    const wave = buildSerpentineWave("W-1", [
      { orderId: "1", sku: "A", size: "42", color: "T", qty: 2, warehouseBin: "B1", zone: "A", aisle: 1, bay: 4 },
      { orderId: "2", sku: "B", size: "41", color: "T", qty: 1, warehouseBin: "B2", zone: "A", aisle: 1, bay: 1 },
      { orderId: "3", sku: "C", size: "43", color: "T", qty: 3, warehouseBin: "B3", zone: "A", aisle: 2, bay: 2 },
    ]);
    expect(wave.orderedPicks[0].bay).toBe(1);
    expect(wave.travelReductionPct).toBeGreaterThan(0);

    const claim = gradeReturnItem("RMA-1", "GRADE_C_DEFECT_CLAIM", 2, "58.40");
    expect(claim.restockToLedger).toBe(false);
    expect(claim.supplierClaimEur).toBe("116.80");
  });

  it("blocks high-risk B2C size-sweep orders and detects tampered audit chain", () => {
    const fraud = screenB2CCheckout({
      orderId: "B2C-1",
      amountEur: 1200,
      ipCountry: "NG",
      shippingCountry: "IT",
      cardBinCountry: "US",
      attemptsLastHour: 4,
      distinctSizesInCart: 6,
      isFreightForwarder: true,
      priorChargebackMatch: false,
      threeDsAuthenticated: false,
    });
    expect(fraud.decision).toBe("BLOCK_HOLD");

    const chain: AuditEntry[] = [];
    appendAuditEntry(chain, "admin", "ACTION_1", "E1", { ok: true }, "2026-12-23T10:00:00.000Z");
    appendAuditEntry(chain, "buyer", "ACTION_2", "E2", { ok: true }, "2026-12-23T10:01:00.000Z");
    expect(verifyAuditChain(chain).valid).toBe(true);
    chain[0].action = "TAMPERED";
    expect(verifyAuditChain(chain).valid).toBe(false);
    expect(verifyAuditChain(chain).brokenAtSeq).toBe(1);
  });

  it("enforces RBAC permissions server-side", () => {
    expect(() => assertRolePermission("retailer", "b2b:approve-override")).toThrow(/ST-1013/);
    expect(() => assertRolePermission("admin", "b2b:approve-override")).not.toThrow();
  });
});
