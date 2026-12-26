/**
 * Single-Source Billing Entitlements (Milestone 5).
 * Both server-side guards and /pricing read from PLAN_ENTITLEMENTS so UI and product never disagree.
 */

import { TradeProblemError } from "@/lib/domain/errors";

export type PlanTier = "SANDBOX" | "SMB_TRADE_DESK" | "MULTI_SHOP_WMS";

export interface PlanEntitlement {
  tier: PlanTier;
  name: string;
  monthlyPriceEur: number;
  maxShops: number;
  maxUsers: number;
  wmsEnabled: boolean;
  apiRateLimitPerMin: number;
  auditRetentionDays: number;
  features: string[];
}

export const PLAN_ENTITLEMENTS: Record<PlanTier, PlanEntitlement> = {
  SANDBOX: {
    tier: "SANDBOX",
    name: "Sandbox",
    monthlyPriceEur: 0,
    maxShops: 1,
    maxUsers: 2,
    wmsEnabled: false,
    apiRateLimitPerMin: 60,
    auditRetentionDays: 30,
    features: [
      "1 storefront (sandbox)",
      "Up to 2 team users",
      "Ledger & landed cost calculator",
      "30-day audit retention",
    ],
  },
  SMB_TRADE_DESK: {
    tier: "SMB_TRADE_DESK",
    name: "SMB Trade Desk",
    monthlyPriceEur: 149,
    maxShops: 3,
    maxUsers: 10,
    wmsEnabled: false,
    apiRateLimitPerMin: 300,
    auditRetentionDays: 365,
    features: [
      "Up to 3 storefronts",
      "Up to 10 team users",
      "B2B quotes, credit holds & EU VAT reverse charge",
      "Customs document gate & EUR.1 preference",
      "365-day audit retention",
    ],
  },
  MULTI_SHOP_WMS: {
    tier: "MULTI_SHOP_WMS",
    name: "Multi-Shop & WMS",
    monthlyPriceEur: 349,
    maxShops: 15,
    maxUsers: 50,
    wmsEnabled: true,
    apiRateLimitPerMin: 1000,
    auditRetentionDays: 2555,
    features: [
      "Up to 15 storefronts",
      "Up to 50 team users",
      "Full Hal Far WMS wave picking & SSCC-18 labels",
      "API keys & HMAC-SHA256 webhooks",
      "7-year immutable audit retention",
    ],
  },
};

export function assertTenantEntitlement(
  tier: PlanTier,
  capability: "wms" | "create_shop" | "invite_user",
  currentCount = 0,
): void {
  const ent = PLAN_ENTITLEMENTS[tier];
  if (capability === "wms" && !ent.wmsEnabled) {
    throw new TradeProblemError(
      "ST-1013",
      403,
      "PLAN_UPGRADE_REQUIRED",
      `Plan ${ent.name} does not include WMS access. Upgrade to Multi-Shop & WMS.`,
    );
  }
  if (capability === "create_shop" && currentCount >= ent.maxShops) {
    throw new TradeProblemError(
      "ST-1013",
      403,
      "SHOP_LIMIT_REACHED",
      `Plan ${ent.name} allows up to ${ent.maxShops} shop(s).`,
    );
  }
  if (capability === "invite_user" && currentCount >= ent.maxUsers) {
    throw new TradeProblemError(
      "ST-1013",
      403,
      "USER_LIMIT_REACHED",
      `Plan ${ent.name} allows up to ${ent.maxUsers} user(s).`,
    );
  }
}
