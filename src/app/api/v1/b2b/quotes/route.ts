import { resolveWriteRole } from "@/lib/auth/session";
import { z } from "zod";
import { handleTradeRoute } from "@/lib/api/http";
import { assertRolePermission, } from "@/lib/auth/rbac";
import {
  assertCreditAndMarginForQuote,
  computePriceWaterfall,
  evaluateCreditExposure,
} from "@/lib/domain/b2bCreditPricing";
import { appendAuditEntry } from "@/lib/domain/auditObservabilityFlags";
import { assertB2bPrepackCompliance, resolveArticleWorkflowProfile } from "@/lib/domain/articleWorkflows";
import { nowUtc } from "@/lib/domain/errors";
import { buildPublicSnapshot, getTradeState } from "@/lib/store/tradeStore";

const BodySchema = z.object({
  accountCode: z.string().min(3),
  sku: z.string().default("RUN-CARB-01"),
  quantity: z.number().int().positive().default(20),
  volumeDiscountRate: z.string().default("0.10"),
  earlySettlementRebateRate: z.string().default("0.02"),
  coopMarketingAllowanceRate: z.string().default("0.03"),
  freightSubsidyEur: z.string().default("2.50"),
  enforcePrepack: z.boolean().optional(),
  allowBrokenPackOverride: z.boolean().optional(),
});

export async function POST(req: Request) {
  return handleTradeRoute(req, "b2b.quote", async () => {
    const { role } = resolveWriteRole(req);
    assertRolePermission(role, "b2b:quote");
    const parsed = BodySchema.parse(await req.json());
    const state = getTradeState();
    const account = state.retailers.find((r) => r.accountCode === parsed.accountCode) ?? state.retailers[0];
    const variant = state.variants.find((v) => v.sku.toUpperCase() === parsed.sku.trim().toUpperCase()) ?? state.variants[0];
    const profile = resolveArticleWorkflowProfile({
      sku: variant.sku,
      category: variant.category,
      hsCode: variant.hsCode,
      workflowType: variant.workflowType,
    });
    assertB2bPrepackCompliance(profile, parsed.quantity, parsed.enforcePrepack, parsed.allowBrokenPackOverride);

    const strictV2 = state.flags.find((f) => f.key === "strict_margin_guardrail_v2")?.enabled ?? false;
    const waterfall = computePriceWaterfall({
      msrpExVatEur: variant.msrpExVatEur,
      wholesaleListEur: variant.wholesaleListEur ?? "96.00",
      unitLandedCostEur: variant.unitLandedCostEur,
      volumeDiscountRate: parsed.volumeDiscountRate,
      earlySettlementRebateRate: parsed.earlySettlementRebateRate,
      coopMarketingAllowanceRate: parsed.coopMarketingAllowanceRate,
      freightSubsidyEur: parsed.freightSubsidyEur,
      strictMarginV2: strictV2,
    });
    const orderTotal = (Number(waterfall.pocketPriceEur) * parsed.quantity).toFixed(2);
    const credit = evaluateCreditExposure(account, orderTotal);
    assertCreditAndMarginForQuote(credit, waterfall);

    const quoteId = `QT-2026-${102 + state.quotes.length}`;
    state.quotes.unshift({
      id: quoteId,
      accountCode: account.accountCode,
      sku: parsed.sku,
      quantity: parsed.quantity,
      pocketPriceEur: waterfall.pocketPriceEur,
      pocketMarginPct: waterfall.pocketMarginPct,
      status: waterfall.guardrailStatus,
      approvedByRole: null,
      approvalReason: null,
      createdAtUtc: nowUtc(),
    });
    appendAuditEntry(state.auditChain, role, "B2B_QUOTE_SUBMITTED", quoteId, {
      accountCode: account.accountCode,
      pocketMarginPct: waterfall.pocketMarginPct,
      status: waterfall.guardrailStatus,
    });
    return { quoteId, credit, waterfall, snapshot: buildPublicSnapshot(role) };
  });
}
