import { hmacSha256Hex, timingSafeStringEqual } from "./crypto";
import type { EnvLike, SubscriptionRecord, SubscriptionStatus } from "./core";

/**
 * Computes a Stripe-compatible `Stripe-Signature` header (`t=...,v1=...`).
 * Uses pure Web-safe HMAC-SHA256 (zero Node-only crypto / Buffer).
 */
export function signStripeWebhookPayload(
  payload: string,
  secret: string,
  timestampSec = Math.floor(Date.now() / 1000),
): string {
  const signedPayload = `${timestampSec}.${payload}`;
  const sig = hmacSha256Hex(secret, signedPayload);
  return `t=${timestampSec},v1=${sig}`;
}

/**
 * Verifies a Stripe webhook signature using constant-time HMAC-SHA256
 * comparison and replay-window tolerance checks.
 */
export function verifyStripeWebhookSignature(
  payload: string,
  header: string | null,
  secret: string,
  toleranceSec = 300,
  nowSec = Math.floor(Date.now() / 1000),
): { valid: boolean; reason?: string; timestamp?: number } {
  if (!header || !secret) return { valid: false, reason: "Missing signature header or secret" };
  const parts = header.split(",").map((p) => p.trim());
  const tPart = parts.find((p) => p.startsWith("t="));
  const v1Parts = parts.filter((p) => p.startsWith("v1=")).map((p) => p.slice(3));
  if (!tPart || v1Parts.length === 0) return { valid: false, reason: "Malformed signature header" };

  const timestamp = Number(tPart.slice(2));
  if (!Number.isFinite(timestamp)) return { valid: false, reason: "Invalid timestamp" };
  if (Math.abs(nowSec - timestamp) > toleranceSec) {
    return { valid: false, reason: "Timestamp outside replay tolerance window" };
  }

  const expected = hmacSha256Hex(secret, `${timestamp}.${payload}`);
  for (const candidate of v1Parts) {
    if (!/^[0-9a-f]+$/i.test(candidate)) continue;
    if (timingSafeStringEqual(candidate.toLowerCase(), expected)) {
      return { valid: true, timestamp };
    }
  }
  return { valid: false, reason: "Signature mismatch" };
}

export function verifyWebhookBearerSecret(authHeader: string | null, expectedSecret: string): boolean {
  if (!authHeader || !expectedSecret) return false;
  const presented = authHeader.toLowerCase().startsWith("bearer ") ? authHeader.slice(7).trim() : authHeader.trim();
  return timingSafeStringEqual(presented, expectedSecret);
}

/**
 * Normalizes a RevenueCat webhook event (Apple App Store / Google Play / Stripe)
 * into a canonical SubscriptionRecord.
 */
export function normalizeRevenueCatWebhookEvent(
  payload: unknown,
  opts: { appId: string; defaultPaidPlanId: string; freePlanId: string },
): { eventId: string; eventType: string; record: SubscriptionRecord | null } {
  const root = (payload && typeof payload === "object" ? payload : {}) as {
    event?: {
      id?: string;
      type?: string;
      app_user_id?: string;
      store?: string;
      expiration_at_ms?: number | null;
      purchased_at_ms?: number | null;
      environment?: string;
    };
  };
  const ev = root.event;
  if (!ev?.id || !ev.type) {
    return { eventId: "", eventType: "unknown", record: null };
  }
  const userId = ev.app_user_id;
  if (!userId) {
    return { eventId: ev.id, eventType: ev.type, record: null };
  }

  const provider: SubscriptionRecord["provider"] =
    ev.store === "APP_STORE" || ev.store === "MAC_APP_STORE"
      ? "apple_iap"
      : ev.store === "PLAY_STORE"
        ? "google_play"
        : "revenuecat";

  const expIso = typeof ev.expiration_at_ms === "number" ? new Date(ev.expiration_at_ms).toISOString() : null;
  let status: SubscriptionStatus = "free";
  let planId = opts.freePlanId;
  let cancelAtPeriodEnd = false;

  switch (ev.type) {
    case "INITIAL_PURCHASE":
    case "RENEWAL":
    case "UNCANCELLATION":
    case "NON_RENEWING_PURCHASE":
    case "PRODUCT_CHANGE":
      status = "active";
      planId = opts.defaultPaidPlanId;
      break;
    case "CANCELLATION":
      status = ev.expiration_at_ms && ev.expiration_at_ms > Date.now() ? "active" : "canceled";
      planId = status === "active" ? opts.defaultPaidPlanId : opts.freePlanId;
      cancelAtPeriodEnd = true;
      break;
    case "BILLING_ISSUE":
      status = "past_due";
      planId = opts.defaultPaidPlanId;
      break;
    case "EXPIRATION":
      status = "canceled";
      planId = opts.freePlanId;
      break;
    default:
      return { eventId: ev.id, eventType: ev.type, record: null };
  }

  return {
    eventId: ev.id,
    eventType: ev.type,
    record: {
      appId: opts.appId,
      userId,
      planId,
      status,
      provider,
      currentPeriodEnd: expIso,
      cancelAtPeriodEnd,
      updatedAt: new Date().toISOString(),
    },
  };
}

export interface WebhookIdempotencyStore {
  hasProcessed(eventId: string): Promise<boolean>;
  markProcessed(eventId: string, appId: string, eventType: string): Promise<void>;
}

export class MemoryWebhookStore implements WebhookIdempotencyStore {
  private seen = new Set<string>();
  async hasProcessed(eventId: string): Promise<boolean> {
    return this.seen.has(eventId);
  }
  async markProcessed(eventId: string, _appId: string, _eventType: string): Promise<void> {
    void _appId;
    void _eventType;
    this.seen.add(eventId);
  }
}

export class SupabaseRestWebhookStore implements WebhookIdempotencyStore {
  constructor(private env: EnvLike = process.env) {}

  async hasProcessed(eventId: string): Promise<boolean> {
    const url = this.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = this.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) return false;
    const res = await fetch(`${url}/rest/v1/saas_webhook_events?event_id=eq.${encodeURIComponent(eventId)}&select=event_id`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      cache: "no-store",
    });
    if (!res.ok) return false;
    const rows = (await res.json()) as { event_id: string }[];
    return rows.length > 0;
  }

  async markProcessed(eventId: string, appId: string, eventType: string): Promise<void> {
    const url = this.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = this.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) return;
    await fetch(`${url}/rest/v1/saas_webhook_events`, {
      method: "POST",
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        Prefer: "resolution=ignore-duplicates",
      },
      body: JSON.stringify({ event_id: eventId, app_id: appId, provider: "stripe", event_type: eventType }),
    });
  }
}

export interface SubscriptionRepository {
  getSubscription(appId: string, userId: string): Promise<SubscriptionRecord | null>;
  upsertSubscription(record: SubscriptionRecord): Promise<void>;
  getCustomerId(appId: string, userId: string): Promise<string | null>;
  upsertCustomer(appId: string, userId: string, email: string | null, customerId: string): Promise<void>;
  findUserByCustomerId(appId: string, customerId: string): Promise<string | null>;
}

export class MemorySubscriptionRepo implements SubscriptionRepository {
  private subs = new Map<string, SubscriptionRecord>();
  private customers = new Map<string, string>();
  private reverseCustomers = new Map<string, string>();

  async getSubscription(appId: string, userId: string): Promise<SubscriptionRecord | null> {
    return this.subs.get(`${appId}:${userId}`) ?? null;
  }
  async upsertSubscription(record: SubscriptionRecord): Promise<void> {
    this.subs.set(`${record.appId}:${record.userId}`, record);
  }
  async getCustomerId(appId: string, userId: string): Promise<string | null> {
    return this.customers.get(`${appId}:${userId}`) ?? null;
  }
  async upsertCustomer(appId: string, userId: string, _email: string | null, customerId: string): Promise<void> {
    this.customers.set(`${appId}:${userId}`, customerId);
    this.reverseCustomers.set(`${appId}:${customerId}`, userId);
  }
  async findUserByCustomerId(appId: string, customerId: string): Promise<string | null> {
    return this.reverseCustomers.get(`${appId}:${customerId}`) ?? null;
  }
}

export class SupabaseRestSubscriptionRepo implements SubscriptionRepository {
  constructor(private env: EnvLike = process.env) {}

  private headers(): Record<string, string> {
    const key = this.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
    return { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
  }

  async getSubscription(appId: string, userId: string): Promise<SubscriptionRecord | null> {
    const url = this.env.NEXT_PUBLIC_SUPABASE_URL;
    if (!url || !this.env.SUPABASE_SERVICE_ROLE_KEY) return null;
    const res = await fetch(
      `${url}/rest/v1/saas_subscriptions?app_id=eq.${encodeURIComponent(appId)}&user_id=eq.${encodeURIComponent(userId)}&select=*`,
      { headers: this.headers(), cache: "no-store" },
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as {
      app_id: string;
      user_id: string;
      plan_id: string;
      status: SubscriptionStatus;
      provider_subscription_id?: string;
      current_period_end?: string | null;
      cancel_at_period_end?: boolean;
      updated_at: string;
    }[];
    const row = rows[0];
    if (!row) return null;
    return {
      appId: row.app_id,
      userId: row.user_id,
      planId: row.plan_id,
      status: row.status,
      providerSubscriptionId: row.provider_subscription_id,
      currentPeriodEnd: row.current_period_end ?? null,
      cancelAtPeriodEnd: Boolean(row.cancel_at_period_end),
      updatedAt: row.updated_at,
    };
  }

  async upsertSubscription(record: SubscriptionRecord): Promise<void> {
    const url = this.env.NEXT_PUBLIC_SUPABASE_URL;
    if (!url || !this.env.SUPABASE_SERVICE_ROLE_KEY) return;
    await fetch(`${url}/rest/v1/saas_subscriptions`, {
      method: "POST",
      headers: { ...this.headers(), Prefer: "resolution=merge-duplicates" },
      body: JSON.stringify({
        app_id: record.appId,
        user_id: record.userId,
        plan_id: record.planId,
        status: record.status,
        provider_subscription_id: record.providerSubscriptionId ?? null,
        current_period_end: record.currentPeriodEnd ?? null,
        cancel_at_period_end: Boolean(record.cancelAtPeriodEnd),
        updated_at: record.updatedAt,
      }),
    });
  }

  async getCustomerId(appId: string, userId: string): Promise<string | null> {
    const url = this.env.NEXT_PUBLIC_SUPABASE_URL;
    if (!url || !this.env.SUPABASE_SERVICE_ROLE_KEY) return null;
    const res = await fetch(
      `${url}/rest/v1/saas_customers?app_id=eq.${encodeURIComponent(appId)}&user_id=eq.${encodeURIComponent(userId)}&select=provider_customer_id`,
      { headers: this.headers(), cache: "no-store" },
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as { provider_customer_id: string }[];
    return rows[0]?.provider_customer_id ?? null;
  }

  async upsertCustomer(appId: string, userId: string, email: string | null, customerId: string): Promise<void> {
    const url = this.env.NEXT_PUBLIC_SUPABASE_URL;
    if (!url || !this.env.SUPABASE_SERVICE_ROLE_KEY) return;
    await fetch(`${url}/rest/v1/saas_customers`, {
      method: "POST",
      headers: { ...this.headers(), Prefer: "resolution=merge-duplicates" },
      body: JSON.stringify({
        app_id: appId,
        user_id: userId,
        email,
        provider: "stripe",
        provider_customer_id: customerId,
      }),
    });
  }

  async findUserByCustomerId(appId: string, customerId: string): Promise<string | null> {
    const url = this.env.NEXT_PUBLIC_SUPABASE_URL;
    if (!url || !this.env.SUPABASE_SERVICE_ROLE_KEY) return null;
    const res = await fetch(
      `${url}/rest/v1/saas_customers?app_id=eq.${encodeURIComponent(appId)}&provider_customer_id=eq.${encodeURIComponent(customerId)}&select=user_id`,
      { headers: this.headers(), cache: "no-store" },
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as { user_id: string }[];
    return rows[0]?.user_id ?? null;
  }
}

export interface BillingAdapter {
  readonly mode: "live" | "local-fallback";
  createCheckoutSession(params: {
    appId: string;
    userId: string;
    email: string | null;
    priceId: string;
    successUrl: string;
    cancelUrl: string;
    customerId?: string | null;
  }): Promise<{ url: string; sessionId: string; customerId?: string }>;
  createBillingPortalSession(params: { customerId: string; returnUrl: string }): Promise<{ url: string }>;
  syncCustomerSubscription(params: {
    appId: string;
    userId: string;
    customerId: string;
    defaultPaidPlanId: string;
    freePlanId: string;
  }): Promise<SubscriptionRecord>;
  cancelActiveSubscriptions(customerId: string): Promise<number>;
}

export class StripeBillingAdapter implements BillingAdapter {
  readonly mode = "live" as const;
  private readonly baseUrl = "https://api.stripe.com/v1";

  constructor(private readonly secretKey: string) {}

  private authHeaders(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.secretKey}`,
      "Content-Type": "application/x-www-form-urlencoded",
    };
  }

  async createCheckoutSession(params: {
    appId: string;
    userId: string;
    email: string | null;
    priceId: string;
    successUrl: string;
    cancelUrl: string;
    customerId?: string | null;
  }): Promise<{ url: string; sessionId: string; customerId?: string }> {
    const body = new URLSearchParams({
      mode: "subscription",
      "line_items[0][price]": params.priceId,
      "line_items[0][quantity]": "1",
      success_url: params.successUrl,
      cancel_url: params.cancelUrl,
      allow_promotion_codes: "true",
      client_reference_id: params.userId,
      "metadata[app_id]": params.appId,
      "metadata[user_id]": params.userId,
    });
    if (params.customerId) body.set("customer", params.customerId);
    else if (params.email) body.set("customer_email", params.email);

    const res = await fetch(`${this.baseUrl}/checkout/sessions`, {
      method: "POST",
      headers: this.authHeaders(),
      body,
    });
    if (!res.ok) throw new Error(`Stripe checkout failed (${res.status})`);
    const data = (await res.json()) as { id: string; url: string; customer?: string };
    return { sessionId: data.id, url: data.url, customerId: data.customer };
  }

  async createBillingPortalSession(params: { customerId: string; returnUrl: string }): Promise<{ url: string }> {
    const body = new URLSearchParams({ customer: params.customerId, return_url: params.returnUrl });
    const res = await fetch(`${this.baseUrl}/billing_portal/sessions`, {
      method: "POST",
      headers: this.authHeaders(),
      body,
    });
    if (!res.ok) throw new Error(`Stripe portal failed (${res.status})`);
    const data = (await res.json()) as { url: string };
    return { url: data.url };
  }

  /**
   * Single-truth Stripe sync: always pulls the canonical latest subscription
   * state from Stripe so out-of-order webhooks never corrupt DB state.
   */
  async syncCustomerSubscription(params: {
    appId: string;
    userId: string;
    customerId: string;
    defaultPaidPlanId: string;
    freePlanId: string;
  }): Promise<SubscriptionRecord> {
    const res = await fetch(
      `${this.baseUrl}/subscriptions?customer=${encodeURIComponent(params.customerId)}&status=all&limit=5`,
      { headers: { Authorization: `Bearer ${this.secretKey}` }, cache: "no-store" },
    );
    if (!res.ok) throw new Error(`Stripe subscription lookup failed (${res.status})`);
    const json = (await res.json()) as {
      data: {
        id: string;
        status: SubscriptionStatus;
        current_period_end?: number;
        cancel_at_period_end?: boolean;
      }[];
    };
    const active = json.data.find((s) => s.status === "active" || s.status === "trialing" || s.status === "past_due");
    const chosen = active ?? json.data[0];
    if (!chosen) {
      return {
        appId: params.appId,
        userId: params.userId,
        planId: params.freePlanId,
        status: "free",
        providerCustomerId: params.customerId,
        currentPeriodEnd: null,
        cancelAtPeriodEnd: false,
        updatedAt: new Date().toISOString(),
      };
    }
    const isPaidStatus = chosen.status === "active" || chosen.status === "trialing" || chosen.status === "past_due";
    return {
      appId: params.appId,
      userId: params.userId,
      planId: isPaidStatus ? params.defaultPaidPlanId : params.freePlanId,
      status: chosen.status,
      providerCustomerId: params.customerId,
      providerSubscriptionId: chosen.id,
      currentPeriodEnd: chosen.current_period_end ? new Date(chosen.current_period_end * 1000).toISOString() : null,
      cancelAtPeriodEnd: Boolean(chosen.cancel_at_period_end),
      updatedAt: new Date().toISOString(),
    };
  }

  async cancelActiveSubscriptions(customerId: string): Promise<number> {
    const listRes = await fetch(
      `${this.baseUrl}/subscriptions?customer=${encodeURIComponent(customerId)}&status=all&limit=10`,
      { headers: { Authorization: `Bearer ${this.secretKey}` }, cache: "no-store" },
    );
    if (!listRes.ok) return 0;
    const list = (await listRes.json()) as { data: { id: string; status: string }[] };
    let canceled = 0;
    for (const sub of list.data) {
      if (sub.status === "active" || sub.status === "trialing" || sub.status === "past_due") {
        const del = await fetch(`${this.baseUrl}/subscriptions/${encodeURIComponent(sub.id)}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${this.secretKey}` },
        });
        if (del.ok) canceled++;
      }
    }
    return canceled;
  }
}

export class SandboxBillingAdapter implements BillingAdapter {
  readonly mode = "local-fallback" as const;
  public canceledCustomers: string[] = [];

  async createCheckoutSession(params: {
    appId: string;
    userId: string;
    email: string | null;
    priceId: string;
    successUrl: string;
    cancelUrl: string;
  }): Promise<{ url: string; sessionId: string; customerId?: string }> {
    const sessionId = `cs_sandbox_${params.appId}_${params.userId.slice(0, 8)}`;
    const sep = params.successUrl.includes("?") ? "&" : "?";
    return {
      sessionId,
      url: `${params.successUrl}${sep}session_id=${encodeURIComponent(sessionId)}&sandbox=1`,
      customerId: `cus_sandbox_${params.userId.slice(0, 8)}`,
    };
  }

  async createBillingPortalSession(params: { customerId: string; returnUrl: string }): Promise<{ url: string }> {
    return { url: params.returnUrl };
  }

  async syncCustomerSubscription(params: {
    appId: string;
    userId: string;
    customerId: string;
    defaultPaidPlanId: string;
  }): Promise<SubscriptionRecord> {
    return {
      appId: params.appId,
      userId: params.userId,
      planId: params.defaultPaidPlanId,
      status: "active",
      providerCustomerId: params.customerId,
      providerSubscriptionId: `sub_sandbox_${params.appId}`,
      currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      cancelAtPeriodEnd: false,
      updatedAt: new Date().toISOString(),
    };
  }

  async cancelActiveSubscriptions(customerId: string): Promise<number> {
    this.canceledCustomers.push(customerId);
    return 1;
  }
}
