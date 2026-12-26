/**
 * Multi-Tenant Registry & Isolation Helper (Milestone 5).
 * Seeded with two synthetic Malta tenants to prove strict scoping in tests.
 */

import type { PlanTier } from "@/lib/billing/entitlements";

export interface TenantInfo {
  id: string;
  name: string;
  planTier: PlanTier;
  countryIso: string;
}

export const TENANTS: Record<string, TenantInfo> = {
  "valletta-imports": {
    id: "valletta-imports",
    name: "Valletta Sports Imports Ltd.",
    planTier: "MULTI_SHOP_WMS",
    countryIso: "MT",
  },
  "sliema-pro-sports": {
    id: "sliema-pro-sports",
    name: "Sliema Pro Sports (Synthetic Tenant 2)",
    planTier: "SANDBOX",
    countryIso: "MT",
  },
};

export function resolveTenantId(req: Request): string {
  const header = req.headers.get("x-tenant-id")?.trim().toLowerCase();
  if (header && header in TENANTS) {
    return header;
  }
  return "valletta-imports";
}
