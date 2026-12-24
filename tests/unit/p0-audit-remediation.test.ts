import { describe, expect, it } from "vitest";
import {
  buildPublicSnapshot,
  getTradeState,
  upsertInventoryVariant,
} from "@/lib/store/tradeStore";
import { calculateLandedCost } from "@/lib/domain/landedCost";
import { evaluateRedTeamAudit } from "@/lib/domain/usabilityEngine";
import {
  resolveRequestRole,
  signSessionToken,
  verifySessionToken,
} from "@/lib/auth/session";

describe("P0 Deeper Audit Remediation", () => {
  it("blocks duplicate SKU (case-insensitive) and negative -999 qty without changing stock", () => {
    const before = buildPublicSnapshot("admin").kpis.totalOnHand;

    expect(() =>
      upsertInventoryVariant(
        "admin",
        {
          sku: "run-carb-01",
          title: "Duplicate Attempt",
          category: "Footwear",
          size: "eu 41",
          color: "harbor teal",
          warehouseBin: "HF-A01-01",
          abcZone: "A",
          msrpExVatEur: "149.00",
          onHand: -999,
        },
        "create",
      ),
    ).toThrow(/ST-4008/);

    expect(() =>
      upsertInventoryVariant(
        "admin",
        {
          sku: "BRAND-NEW-NEG",
          title: "Negative Qty Attempt",
          category: "Footwear",
          size: "EU 42",
          color: "Navy",
          warehouseBin: "HF-A01-09",
          abcZone: "A",
          msrpExVatEur: "129.00",
          onHand: -999,
        },
        "create",
      ),
    ).toThrow(/ST-1001/);

    const after = buildPublicSnapshot("admin").kpis.totalOnHand;
    expect(after).toBe(before);
  });

  it("redacts internal cost and margin fields for retailer role snapshot", () => {
    const snap = buildPublicSnapshot("retailer");
    expect(snap.inventory[0]?.unitLandedCostEur).toBe("REDACTED");
    expect(snap.orders[0]?.realizedMarginEur).toBe("REDACTED");
    expect(snap.orders[0]?.pocketMarginPct).toBe(0);
    expect(snap.quotes[0]?.pocketMarginPct).toBe(0);
  });

  it("reconciles landed cost components to EUR 0.00 gap across all FX scenarios", () => {
    const scenarios = ["BASE_EUR_USD_108", "USD_SPIKE_100", "EUR_STRONG_115"] as const;
    for (const scenario of scenarios) {
      const res = calculateLandedCost({
        scenario,
        oceanFreightEur: "3850.00",
        marineInsuranceRate: "0.0065",
        maltaPortThcEur: "640.00",
        localHaulageHalFarEur: "420.00",
        lines: [
          { sku: "RUN-CARB-01", hsCode: "6404.11.00", quantity: 400, unitFobUsd: "42.00", cbmPerUnit: 0.011, hasFtaCertificate: false },
          { sku: "PAD-PRO-09", hsCode: "9506.51.00", quantity: 220, unitFobUsd: "54.00", cbmPerUnit: 0.015, hasFtaCertificate: false },
          { sku: "FBL-MTC-05", hsCode: "9506.62.00", quantity: 600, unitFobUsd: "9.80", cbmPerUnit: 0.009, hasFtaCertificate: false },
        ],
      });
      expect(res.conservationVerified).toBe(true);
      const sum =
        Number(res.totalFobEur) +
        Number(res.totalFreightEur) +
        Number(res.totalInsuranceEur) +
        Number(res.totalPortThcEur) +
        Number(res.totalDutyEur) +
        Number(res.totalHaulageEur);
      expect(Math.abs(sum - Number(res.totalLandedExVatEur))).toBeLessThanOrEqual(0.01);
    }
  });

  it("removes all 10/10 and A+ self-grades from verification lab report", async () => {
    const report = await evaluateRedTeamAudit(getTradeState());
    const serialized = JSON.stringify(report);
    expect(serialized).not.toMatch(/10\/10/);
    expect(serialized).not.toMatch(/"A\+"/);
    expect(serialized).toContain("NOT MEASURED");
    expect(report.totalProbesPassed).toBe(report.totalProbes);
  });

  it("prevents registered retailer session from escalating via x-trade-role header", () => {
    const token = signSessionToken({
      sub: "usr_test",
      email: "retail@example.com",
      displayName: "Retail User",
      organization: "Test Shop",
      role: "retailer",
      authMode: "registered_account",
      issuedAtUtc: new Date().toISOString(),
      expUtc: new Date(Date.now() + 60_000).toISOString(),
    });
    expect(verifySessionToken(token)?.role).toBe("retailer");
    expect(verifySessionToken(`${token}tampered`)).toBeNull();

    const spoofedReq = new Request("http://127.0.0.1:3135/api/v1/records", {
      headers: {
        cookie: `sportstrade_session=${encodeURIComponent(token)}`,
        "x-trade-role": "admin",
      },
    });
    expect(resolveRequestRole(spoofedReq, "retailer").role).toBe("retailer");
  });
});
