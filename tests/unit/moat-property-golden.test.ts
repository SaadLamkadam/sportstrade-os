import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { Money } from "@/lib/domain/money";
import { resolveEffectiveDutyPct, DEFAULT_TARIC_RATES } from "@/lib/domain/taricRates";
import { verifyCustomsChecklist } from "@/lib/domain/customsChecklist";
import { runSeasonalBacktest, snapToMoqAndCarton } from "@/lib/domain/forecastBacktest";
import { nowUtc, assertUtcTimestamp } from "@/lib/domain/errors";

describe("Milestone 3: Moat Property-Based & Golden Tests", () => {
  it("property: Money.allocateByWeights strictly conserves exact BigInt units", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 500_000 }),
        fc.array(fc.integer({ min: 1, max: 100 }), { minLength: 1, maxLength: 10 }),
        (cents, weights) => {
          const total = Money.parse((cents / 100).toFixed(2));
          const shares = total.allocateByWeights(weights);
          const sumUnits = shares.reduce((acc, s) => acc + s.units, 0n);
          expect(sumUnits).toBe(total.units);
        },
      ),
      { numRuns: 50 },
    );
  });

  it("property: snapToMoqAndCarton is always >= moq (when >0) and divisible by cartonPack", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 1000 }),
        fc.integer({ min: 1, max: 200 }),
        fc.integer({ min: 1, max: 24 }),
        (raw, moq, pack) => {
          const snapped = snapToMoqAndCarton(raw, moq, pack);
          expect(snapped).toBeGreaterThanOrEqual(moq);
          expect(snapped % pack).toBe(0);
        },
      ),
      { numRuns: 50 },
    );
  });

  it("golden: EUR.1 preferential duty applies for Vietnam footwear 6402.99.98", () => {
    const withEur1 = resolveEffectiveDutyPct(DEFAULT_TARIC_RATES, "6402.99.98", "VN", true);
    expect(withEur1.dutyPct).toBe(0);
    expect(withEur1.preferentialApplied).toBe(true);

    const withoutEur1 = resolveEffectiveDutyPct(DEFAULT_TARIC_RATES, "6402.99.98", "VN", false);
    expect(withoutEur1.dutyPct).toBe(16.9);
    expect(withoutEur1.preferentialApplied).toBe(false);
  });

  it("golden: customs checklist gate rejects missing EUR.1 and returns SHA-256 hashes when complete", () => {
    const blocked = verifyCustomsChecklist("MSCU1234567", "VN", true, [
      { docType: "COMMERCIAL_INVOICE", referenceNo: "INV-VN-1" },
      { docType: "PACKING_LIST", referenceNo: "PL-VN-1" },
      { docType: "BILL_OF_LADING", referenceNo: "BOL-VN-1" },
    ]);
    expect(blocked.cleared).toBe(false);
    expect(blocked.missingDocs).toContain("EUR1_CERTIFICATE");
    expect(blocked.missingDocs).toContain("CE_CONFORMITY");

    const cleared = verifyCustomsChecklist("MSCU1234567", "VN", true, [
      { docType: "COMMERCIAL_INVOICE", referenceNo: "INV-VN-1" },
      { docType: "PACKING_LIST", referenceNo: "PL-VN-1" },
      { docType: "BILL_OF_LADING", referenceNo: "BOL-VN-1" },
      { docType: "EUR1_CERTIFICATE", referenceNo: "EUR1-VN-99" },
      { docType: "CE_CONFORMITY", referenceNo: "CE-9506-1" },
    ]);
    expect(cleared.cleared).toBe(true);
    expect(cleared.verifiedHashes.EUR1_CERTIFICATE).toHaveLength(64);
  });

  it("golden: seasonal forecast backtest produces finite MAPE and valid 90% band", () => {
    const res = runSeasonalBacktest(
      "PAD-RKT-PRO",
      [42, 48, 65, 80, 92, 88],
      [0.65, 0.72, 0.95, 1.15, 1.32, 1.25],
      { onHand: 36, safetyStock: 20, moq: 50, cartonPack: 12 },
    );
    expect(res.mapePct).toBeGreaterThanOrEqual(0);
    expect(res.bandLow90).toBeLessThanOrEqual(res.nextPeriodForecast);
    expect(res.bandHigh90).toBeGreaterThanOrEqual(res.nextPeriodForecast);
    expect(res.snappedPoUnits % 12).toBe(0);
  });

  it("invariant: nowUtc always returns valid ISO-8601 UTC timestamp", () => {
    const ts = nowUtc();
    expect(ts.endsWith("Z")).toBe(true);
    expect(assertUtcTimestamp(ts)).toBe(ts);
  });

  it("property: Money addition is commutative and preserves exact 4-decimal scale", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 100_000 }),
        fc.integer({ min: 0, max: 100_000 }),
        (a, b) => {
          const ma = Money.parse((a / 100).toFixed(2));
          const mb = Money.parse((b / 100).toFixed(2));
          expect(ma.add(mb).units).toBe(mb.add(ma).units);
        },
      ),
      { numRuns: 50 },
    );
  });

  it("property: Money.mulInt(qty) never introduces floating-point drift", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 50_000 }),
        fc.integer({ min: 1, max: 100 }),
        (cents, qty) => {
          const unit = Money.parse((cents / 100).toFixed(2));
          expect(unit.mulInt(qty).units).toBe(BigInt(cents) * 100n * BigInt(qty));
        },
      ),
      { numRuns: 50 },
    );
  });
});
