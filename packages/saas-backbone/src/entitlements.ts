import type {
  EntitlementSnapshot,
  PlanTierSpec,
  SaasAppManifest,
  SubscriptionRecord,
  SubscriptionStatus,
} from "./core";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Evaluates a user's canonical entitlement snapshot with:
 * - Active / trialing paid plan detection
 * - 3-day default `past_due` dunning grace window (warning without sudden lockout)
 * - Cross-app bundle plan support (`bundlePlanIds`)
 */
export function evaluateEntitlement<TState>(
  manifest: SaasAppManifest<TState>,
  sub: SubscriptionRecord | null,
  nowMs = Date.now(),
): EntitlementSnapshot {
  const freePlan: PlanTierSpec =
    manifest.plans.find((p) => p.id === manifest.freePlanId) ?? {
      id: manifest.freePlanId,
      label: "Free",
      features: [],
      quotas: manifest.guestQuotas,
    };
  const primaryPaidPlan: PlanTierSpec =
    manifest.plans.find((p) => p.isPaid) ?? freePlan;

  const allFeatures = new Set<string>();
  for (const plan of manifest.plans) {
    for (const feat of plan.features) allFeatures.add(feat);
  }

  const graceDays = manifest.pastDueGraceDays ?? 3;
  const status: SubscriptionStatus = sub?.status ?? "free";
  const periodEndMs = sub?.currentPeriodEnd ? Date.parse(sub.currentPeriodEnd) : null;
  const inGrace =
    status === "past_due" &&
    periodEndMs !== null &&
    Number.isFinite(periodEndMs) &&
    periodEndMs + graceDays * DAY_MS > nowMs;

  const hasPaidAccess = status === "active" || status === "trialing" || inGrace;

  let resolvedPlan = freePlan;
  if (sub && hasPaidAccess) {
    const direct = manifest.plans.find((p) => p.id === sub.planId);
    const isBundle = Boolean(manifest.bundlePlanIds?.includes(sub.planId));
    if (direct) resolvedPlan = direct;
    else if (isBundle) resolvedPlan = primaryPaidPlan;
  }

  const features: Record<string, boolean> = {};
  for (const feat of allFeatures) {
    features[feat] = resolvedPlan.features.includes(feat);
  }

  return {
    appId: manifest.appId,
    userId: sub?.userId ?? null,
    planId: resolvedPlan.id,
    status,
    isPaid: Boolean(resolvedPlan.isPaid && hasPaidAccess),
    billingWarning: inGrace || status === "past_due",
    currentPeriodEnd: sub?.currentPeriodEnd ?? null,
    cancelAtPeriodEnd: Boolean(sub?.cancelAtPeriodEnd),
    features,
    quotas: { ...resolvedPlan.quotas },
  };
}
