export type SubscriptionStatus =
  | "free"
  | "active"
  | "trialing"
  | "past_due"
  | "canceled"
  | "unpaid";

export interface QuotaTierLimits {
  /** Daily request/event limit per metric. */
  [metric: string]: number;
}

export interface PlanTierSpec {
  id: string;
  label: string;
  features: string[];
  quotas: QuotaTierLimits;
  /** Optional Stripe price IDs for checkout mapping. */
  priceIds?: {
    monthly?: string;
    yearly?: string;
  };
  /** When true, treated as a paid tier in billing flows. */
  isPaid?: boolean;
}

export interface SaasAppManifest<TState = Record<string, unknown>> {
  appId: string;
  appName: string;
  freePlanId: string;
  /** Optional cross-app bundle plan IDs that unlock the primary paid tier. */
  bundlePlanIds?: string[];
  /** Grace window in days for `past_due` subscriptions before downgrading. */
  pastDueGraceDays?: number;
  /** Default daily limits for unauthenticated guests. */
  guestQuotas: QuotaTierLimits;
  /** Plans keyed by planId. */
  plans: PlanTierSpec[];
  /** Optional fallback state type marker for callers. */
  stateVersion?: number;
  _stateType?: TState;
}

export type BillingProvider = "stripe" | "apple_iap" | "google_play" | "revenuecat" | "sandbox";

export interface SubscriptionRecord {
  appId: string;
  userId: string;
  planId: string;
  status: SubscriptionStatus;
  provider?: BillingProvider;
  providerCustomerId?: string;
  providerSubscriptionId?: string;
  currentPeriodEnd?: string | null;
  cancelAtPeriodEnd?: boolean;
  updatedAt: string;
}

export interface EntitlementSnapshot {
  appId: string;
  userId: string | null;
  planId: string;
  status: SubscriptionStatus;
  isPaid: boolean;
  billingWarning: boolean;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  features: Record<string, boolean>;
  quotas: QuotaTierLimits;
}

export interface QuotaDecision {
  allowed: boolean;
  metric: string;
  remaining: number;
  limit: number;
  resetAt: number;
  reason?: "rate_limit" | "budget_cap";
  fallback: "heuristic";
}

export type ServiceMode = "live" | "local-fallback";

export interface CapabilityMatrix {
  auth: ServiceMode;
  billing: ServiceMode;
  rateLimit: ServiceMode;
  email: ServiceMode;
  adminDb: ServiceMode;
}

export interface EnvLike {
  [key: string]: string | undefined;
}

export function detectCapabilities(env: EnvLike = process.env): CapabilityMatrix {
  return {
    auth: env.NEXT_PUBLIC_SUPABASE_URL && env.NEXT_PUBLIC_SUPABASE_ANON_KEY ? "live" : "local-fallback",
    billing: env.STRIPE_SECRET_KEY ? "live" : "local-fallback",
    rateLimit: env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN ? "live" : "local-fallback",
    email: env.RESEND_API_KEY ? "live" : "local-fallback",
    adminDb: env.NEXT_PUBLIC_SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY ? "live" : "local-fallback",
  };
}
