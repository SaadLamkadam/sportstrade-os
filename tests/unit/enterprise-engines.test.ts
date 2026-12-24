import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { getOrderMachinePaths, transitionOrderState } from "@/lib/domain/orderMachine";
import { evaluateShopOrderPolicy } from "@/lib/domain/policyRulesEngine";
import { runCounterfactualScenario } from "@/lib/domain/scenarioEngine";
import { evaluateRedTeamAudit } from "@/lib/domain/usabilityEngine";
import { checkoutShopOrder, creditOutletRefurbPool, getTradeState, transitionOmnichannelOrder, upsertShop } from "@/lib/store/tradeStore";

describe("SportsTrade OS Enterprise OSS Engines", () => {
  it("validates XState order lifecycle transitions and reachability", () => {
    const paths = getOrderMachinePaths();
    expect(paths.some((p) => p.state === "INVOICED")).toBe(true);
    expect(paths.some((p) => p.state === "RMA_RETURNED")).toBe(true);

    expect(transitionOrderState("HOLD_REVIEW", { type: "APPROVE_ORDER" }).valid).toBe(true);
    expect(transitionOrderState("HOLD_REVIEW", { type: "APPROVE_ORDER" }).nextState).toBe("CONFIRMED");
    expect(transitionOrderState("HOLD_REVIEW", { type: "ISSUE_INVOICE" }).valid).toBe(false);
  });

  it("enforces json-rules-engine fraud, credit, and margin guardrails", async () => {
    const bot = await evaluateShopOrderPolicy({
      channel: "B2C_WEB",
      unitMsrpEur: "149.00",
      unitLandedCostEur: "58.40",
      quantity: 6,
      shopDiscountPct: 0,
      vatRatePct: 18,
      distinctSizes: 5,
      riskSignal: "bot",
      overdue60dPlusEur: 0,
      guardrailsEnabled: true,
    });
    expect(bot.decision).toBe("HOLD_REVIEW");
    expect(bot.firedRules).toContain("b2c-size-sweep-fraud");

    const overdue = await evaluateShopOrderPolicy({
      channel: "B2B_PORTAL",
      unitMsrpEur: "149.00",
      wholesaleListEur: "96.00",
      unitLandedCostEur: "58.40",
      quantity: 10,
      shopDiscountPct: 8,
      vatRatePct: 0,
      distinctSizes: 2,
      riskSignal: "overdue_b2b",
      overdue60dPlusEur: 4200,
      guardrailsEnabled: true,
    });
    expect(overdue.decision).toBe("HOLD_REVIEW");
    expect(overdue.firedRules).toContain("b2b-overdue-credit-hold");
  });

  it("runs deterministic counterfactual scenarios with zero oversells under guardrails (fast-check)", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 999999 }),
        fc.integer({ min: 0, max: 80 }),
        fc.integer({ min: 0, max: 35 }),
        async (seed, demandSurgePct, botAttackRatePct) => {
          const r1 = await runCounterfactualScenario({
            name: "fc-test",
            seed,
            horizonDays: 14,
            demandSurgePct,
            fxShockMode: "BASE_108",
            containerDelayDays: 5,
            botAttackRatePct,
            overdueB2bOrderCount: 1,
            returnRatePct: 8,
          });
          const r2 = await runCounterfactualScenario({
            name: "fc-test",
            seed,
            horizonDays: 14,
            demandSurgePct,
            fxShockMode: "BASE_108",
            containerDelayDays: 5,
            botAttackRatePct,
            overdueB2bOrderCount: 1,
            returnRatePct: 8,
          });
          expect(r1.guardrailsOn.oversellUnits).toBe(0);
          expect(r1.deltas.netProtectionValueEur).toBe(r2.deltas.netProtectionValueEur);
        },
      ),
      { numRuns: 15 },
    );
  });

  it("executes closed-loop shop creation -> checkout -> ship -> invoice -> outlet refurb credit", async () => {
    const shop = upsertShop("admin", {
      slug: "unit-club-shop",
      name: "Unit Club Shop",
      channel: "CLUB_MICROSHOP",
      discountPct: 10,
      vatRatePct: 18,
    });
    expect(shop.slug).toBe("unit-club-shop");

    const chk = await checkoutShopOrder("admin", {
      shopSlug: "unit-club-shop",
      customerName: "Unit Runner",
      riskSignal: "standard",
      lines: [{ sku: "RUN-CARB-01", size: "EU 42", color: "Harbor Teal", quantity: 1 }],
    });
    expect(chk.ok).toBe(true);
    if (!chk.ok) return;

    // Mandatory pick -> pack -> ship sequence
    expect(transitionOrderState("CONFIRMED", { type: "SHIP_ORDER" }).valid).toBe(false);
    expect(transitionOrderState("PICKING", { type: "SHIP_ORDER" }).valid).toBe(false);

    const picking = transitionOmnichannelOrder("admin", chk.order.id, { type: "ASSIGN_WAVE" });
    expect(picking.ok).toBe(true);
    const packed = transitionOmnichannelOrder("admin", chk.order.id, { type: "PACK_ORDER" });
    expect(packed.ok).toBe(true);
    const shipped = transitionOmnichannelOrder("admin", chk.order.id, { type: "SHIP_ORDER" });
    expect(shipped.ok).toBe(true);
    const invoiced = transitionOmnichannelOrder("admin", chk.order.id, { type: "ISSUE_INVOICE" });
    expect(invoiced.ok).toBe(true);
    if (invoiced.ok) {
      expect(invoiced.order.invoiceNo).toMatch(/^INV-MT-2026-/);
    }

    const beforeOutlet = getTradeState().shops.find((s) => s.slug === "hal-far-outlet")?.outletRefurbUnits ?? 0;
    creditOutletRefurbPool(3);
    const afterOutlet = getTradeState().shops.find((s) => s.slug === "hal-far-outlet")?.outletRefurbUnits ?? 0;
    expect(afterOutlet).toBe(beforeOutlet + 3);
  });

  it("blocks overstock 9999 and negative/fractional checkout quantities", async () => {
    const over = await checkoutShopOrder("admin", {
      shopSlug: "malta-athletics",
      customerName: "Attack Buyer",
      riskSignal: "standard",
      lines: [{ sku: "RUN-CARB-01", size: "EU 41", color: "Harbor Teal", quantity: 9999 }],
    });
    expect(over.ok).toBe(false);
    if (!over.ok) expect(over.code).toBe("ST-1002");

    const frac = await checkoutShopOrder("admin", {
      shopSlug: "malta-athletics",
      customerName: "Attack Buyer",
      riskSignal: "standard",
      lines: [{ sku: "RUN-CARB-01", size: "EU 41", color: "Harbor Teal", quantity: 2.5 }],
    });
    expect(frac.ok).toBe(false);
    if (!frac.ok) expect(frac.code).toBe("ST-1001");
  });

  it("runs honest Red-Team audit report with explicit human study disclosure", async () => {
    const report = await evaluateRedTeamAudit(getTradeState());
    expect(report.p0Probes.length).toBe(12);
    expect(report.verificationScopes.length).toBe(4);
    expect(report.humanStudyDisclosure).toContain("NOT MEASURED");
  });
});
