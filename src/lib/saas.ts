import { createSaasBackbone } from "@saas/backbone/next";
import type { SaasAppManifest } from "@saas/backbone/core";

export const SPORTSTRADE_MANIFEST: SaasAppManifest = {
  appId: "sportstrade-os",
  appName: "SportsTrade OS",
  freePlanId: "free",
  bundlePlanIds: ["enterprise_bundle"],
  pastDueGraceDays: 3,
  guestQuotas: { api_daily: 200 },
  plans: [
    {
      id: "free",
      label: "Synthetic Demo",
      features: ["core", "ledger_view", "landed_cost_sim"],
      quotas: { api_daily: 500 },
      isPaid: false,
    },
    {
      id: "b2b_wholesale",
      label: "B2B Trade Desk",
      features: ["core", "ledger_view", "landed_cost_sim", "b2b_credit_engine", "wms_waves"],
      quotas: { api_daily: 5000 },
      isPaid: true,
    },
    {
      id: "enterprise_importer",
      label: "EU Importer Pro",
      features: ["core", "ledger_view", "landed_cost_sim", "b2b_credit_engine", "wms_waves", "customs_gate"],
      quotas: { api_daily: 50000 },
      isPaid: true,
    },
  ],
};

export const sportstradeSaas = createSaasBackbone(SPORTSTRADE_MANIFEST);
