import { sha256Hex } from "./crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { detectCapabilities, type CapabilityMatrix, type EntitlementSnapshot, type EnvLike, type QuotaDecision, type SaasAppManifest } from "./core";
import {
  deleteSupabaseAuthUser,
  hasSupabaseSessionCookie,
  isAdminIdentity,
  MemoryUserDirectoryRepo,
  resolveRequestUser,
  sendSupabaseOtp,
  sendSupabasePasswordReset,
  SupabaseRestUserDirectoryRepo,
  type UserDirectoryRepository,
  type VerifiedAuthUser,
} from "./auth";
import {
  MemorySubscriptionRepo,
  MemoryWebhookStore,
  normalizeRevenueCatWebhookEvent,
  SandboxBillingAdapter,
  StripeBillingAdapter,
  SupabaseRestSubscriptionRepo,
  SupabaseRestWebhookStore,
  verifyStripeWebhookSignature,
  verifyWebhookBearerSecret,
  type BillingAdapter,
  type SubscriptionRepository,
  type WebhookIdempotencyStore,
} from "./billing";
import { evaluateEntitlement } from "./entitlements";
import { createRateLimitStore, SlidingWindowShield } from "./shield";
import { createLifecycleOutbox, type LifecycleOutbox } from "./lifecycle";

export interface SaasBackbone<TState = Record<string, unknown>> {
  readonly manifest: SaasAppManifest<TState>;
  readonly capabilities: CapabilityMatrix;
  readonly billing: BillingAdapter;
  readonly repo: SubscriptionRepository;
  readonly users: UserDirectoryRepository;
  readonly webhooks: WebhookIdempotencyStore;
  readonly shield: SlidingWindowShield;
  readonly outbox: LifecycleOutbox;
  getEntitlementForRequest(request: Request): Promise<{
    user: VerifiedAuthUser | null;
    suspended: boolean;
    entitlement: EntitlementSnapshot;
  }>;
  guardRequest(
    request: Request,
    metric: string,
    opts?: { estimatedCostUsd?: number; dailyBudgetUsd?: number },
  ): Promise<{ user: VerifiedAuthUser | null; suspended: boolean; entitlement: EntitlementSnapshot; quota: QuotaDecision }>;
}

export function createSaasBackbone<TState = Record<string, unknown>>(
  manifest: SaasAppManifest<TState>,
  options?: {
    env?: EnvLike;
    billing?: BillingAdapter;
    repo?: SubscriptionRepository;
    users?: UserDirectoryRepository;
    webhooks?: WebhookIdempotencyStore;
    shield?: SlidingWindowShield;
    outbox?: LifecycleOutbox;
  },
): SaasBackbone<TState> {
  const env = options?.env ?? process.env;
  const capabilities = detectCapabilities(env);
  const billing =
    options?.billing ??
    (env.STRIPE_SECRET_KEY ? new StripeBillingAdapter(env.STRIPE_SECRET_KEY) : new SandboxBillingAdapter());
  const repo =
    options?.repo ??
    (capabilities.adminDb === "live" ? new SupabaseRestSubscriptionRepo(env) : new MemorySubscriptionRepo());
  const users =
    options?.users ??
    (capabilities.adminDb === "live" ? new SupabaseRestUserDirectoryRepo(env) : new MemoryUserDirectoryRepo());
  const webhooks =
    options?.webhooks ??
    (capabilities.adminDb === "live" ? new SupabaseRestWebhookStore(env) : new MemoryWebhookStore());
  const shield = options?.shield ?? new SlidingWindowShield(createRateLimitStore(env));
  const outbox = options?.outbox ?? createLifecycleOutbox(env);

  const getEntitlementForRequest = async (request: Request) => {
    const { user, suspended } = await resolveRequestUser(request, { env, userRepo: users });
    if (!user) {
      return { user: null, suspended, entitlement: evaluateEntitlement(manifest, null) };
    }
    const sub = await repo.getSubscription(manifest.appId, user.id);
    return { user, suspended: false, entitlement: evaluateEntitlement(manifest, sub) };
  };

  const guardRequest = async (
    request: Request,
    metric: string,
    opts?: { estimatedCostUsd?: number; dailyBudgetUsd?: number },
  ) => {
    const { user, suspended, entitlement } = await getEntitlementForRequest(request);
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "anon";
    const subjectKey = user ? `u:${user.id}` : `ip:${ip}`;
    const limit = user
      ? (entitlement.quotas[metric] ?? manifest.guestQuotas[metric] ?? 20)
      : (manifest.guestQuotas[metric] ?? 5);
    const quota = await shield.consume({
      appId: manifest.appId,
      subjectKey,
      metric,
      limit,
      estimatedCostUsd: opts?.estimatedCostUsd,
      dailyBudgetUsd: opts?.dailyBudgetUsd,
    });
    return { user, suspended, entitlement, quota };
  };

  return { manifest, capabilities, billing, repo, users, webhooks, shield, outbox, getEntitlementForRequest, guardRequest };
}

/**
 * Next.js 16 `proxy()` factory that refreshes Supabase SSR cookies
 * ONLY when an `sb-` cookie exists on matched routes.
 */
export function createSaasSessionProxy(env: EnvLike = process.env) {
  return async function proxy(request: NextRequest) {
    const response = NextResponse.next({ request });
    const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!supabaseUrl || !anonKey || !hasSupabaseSessionCookie(request.headers.get("cookie"))) {
      return response;
    }
    try {
      const supabase = createServerClient(supabaseUrl, anonKey, {
        cookies: {
          getAll: () => request.cookies.getAll(),
          setAll: (cookiesToSet) => {
            for (const { name, value, options } of cookiesToSet) {
              request.cookies.set(name, value);
              response.cookies.set(name, value, options);
            }
          },
        },
      });
      await supabase.auth.getUser();
    } catch {
      // Non-fatal; downstream handlers verify explicitly.
    }
    return response;
  };
}

export function createAuthCallbackGetHandler<TState>(
  backbone: SaasBackbone<TState>,
  options?: { defaultNext?: string; errorPath?: string },
) {
  return async function GET(request: NextRequest): Promise<Response> {
    const { searchParams, origin } = new URL(request.url);
    const code = searchParams.get("code");
    const rawNext = searchParams.get("next") ?? options?.defaultNext ?? "/learn";
    // Prevent open redirects: allow relative paths only.
    const safeNext = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/learn";

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (code && supabaseUrl && anonKey) {
      const response = NextResponse.redirect(`${origin}${safeNext}`);
      const supabase = createServerClient(supabaseUrl, anonKey, {
        cookies: {
          getAll: () => request.cookies.getAll(),
          setAll: (cookiesToSet) => {
            for (const { name, value, options: cookieOpts } of cookiesToSet) {
              response.cookies.set(name, value, cookieOpts);
            }
          },
        },
      });
      const { data } = await supabase.auth.exchangeCodeForSession(code).catch(() => ({ data: { user: null } }));
      if (data?.user?.id) {
        await backbone.users.upsertUserProfile({
          userId: data.user.id,
          email: data.user.email ?? null,
        });
      }
      return response;
    }

    return NextResponse.redirect(`${origin}${options?.errorPath ?? "/login?error=oauth"}`);
  };
}

/**
 * Rate-limited, anti-enumeration auth actions endpoint (`POST /api/saas/auth`).
 * Supports `send-otp` and `forgot-password`.
 */
export function createAuthGuardPostHandler<TState>(backbone: SaasBackbone<TState>) {
  return async function POST(request: Request): Promise<Response> {
    const body = (await request.json().catch(() => ({}))) as {
      action?: "send-otp" | "forgot-password";
      email?: string;
      redirectTo?: string;
    };
    const email = String(body.email ?? "").trim().toLowerCase();
    const action = body.action;
    if (!email || !email.includes("@") || (action !== "send-otp" && action !== "forgot-password")) {
      return Response.json({ error: "Valid action and email required." }, { status: 400 });
    }

    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "anon";
    const subjectHash = sha256Hex(`${ip}:${email}`).slice(0, 16);
    const isReset = action === "forgot-password";
    const quota = await backbone.shield.consume({
      appId: backbone.manifest.appId,
      subjectKey: `auth:${subjectHash}`,
      metric: isReset ? "auth_reset_hourly" : "auth_otp_hourly",
      limit: isReset ? 4 : 6,
      windowMs: 60 * 60 * 1000,
    });

    const headers = { "X-RateLimit-Remaining": String(quota.remaining) };
    // Anti-enumeration: forgot-password always returns uniform 200.
    if (!quota.allowed) {
      if (isReset) {
        return Response.json({ ok: true, message: "If that address is valid, check your inbox." }, { headers });
      }
      return Response.json({ error: "Too many code requests. Try again later." }, { status: 429, headers });
    }

    const redirectTo =
      body.redirectTo ?? `${process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"}/api/auth/callback`;

    if (backbone.capabilities.auth === "live") {
      if (isReset) {
        await sendSupabasePasswordReset(email, redirectTo);
      } else {
        const res = await sendSupabaseOtp(email, redirectTo);
        if (!res.ok) return Response.json({ error: res.error ?? "Could not send code." }, { status: 500, headers });
      }
    }

    return Response.json(
      { ok: true, message: isReset ? "If that address is valid, check your inbox." : "Code sent." },
      { headers },
    );
  };
}

export function createMeGetHandler<TState>(backbone: SaasBackbone<TState>) {
  return async function GET(request: Request): Promise<Response> {
    const { user, suspended, entitlement } = await backbone.getEntitlementForRequest(request);
    return Response.json({
      appId: backbone.manifest.appId,
      authenticated: Boolean(user),
      suspended,
      user: user ? { id: user.id, email: user.email } : null,
      capabilities: backbone.capabilities,
      entitlement,
    });
  };
}

/**
 * Multi-app user profile & cloud-save state handlers (`GET`, `PATCH`, `PUT` /api/saas/user).
 */
export function createUserHandlers<TState>(backbone: SaasBackbone<TState>) {
  const GET = async (request: Request): Promise<Response> => {
    const { user, profile, suspended } = await resolveRequestUser(request, { userRepo: backbone.users });
    if (suspended) return Response.json({ error: "Account suspended.", suspended: true }, { status: 403 });
    if (!user) return Response.json({ error: "Sign in required." }, { status: 401 });
    const appState = await backbone.users.getAppState<TState>(backbone.manifest.appId, user.id);
    const sub = await backbone.repo.getSubscription(backbone.manifest.appId, user.id);
    return Response.json({
      user,
      profile,
      appState,
      entitlement: evaluateEntitlement(backbone.manifest, sub),
    });
  };

  const PATCH = async (request: Request): Promise<Response> => {
    const { user, suspended } = await resolveRequestUser(request, { userRepo: backbone.users });
    if (suspended) return Response.json({ error: "Account suspended." }, { status: 403 });
    if (!user) return Response.json({ error: "Sign in required." }, { status: 401 });
    const body = (await request.json().catch(() => ({}))) as { displayName?: unknown; avatarUrl?: unknown };
    // Intentionally ignore any client-supplied role or suspendedAt fields.
    const displayName = typeof body.displayName === "string" ? body.displayName.trim().slice(0, 50) : undefined;
    const avatarUrl = typeof body.avatarUrl === "string" ? body.avatarUrl.trim().slice(0, 300) : undefined;
    const profile = await backbone.users.upsertUserProfile({
      userId: user.id,
      email: user.email,
      displayName,
      avatarUrl,
    });
    return Response.json({ profile });
  };

  const PUT = async (request: Request): Promise<Response> => {
    const { user, suspended } = await resolveRequestUser(request, { userRepo: backbone.users });
    if (suspended) return Response.json({ error: "Account suspended." }, { status: 403 });
    if (!user) return Response.json({ error: "Sign in required." }, { status: 401 });
    const raw = await request.text();
    if (raw.length > 250_000) return Response.json({ error: "State payload exceeds 250KB limit." }, { status: 413 });
    let body: { state?: TState; schemaVersion?: number };
    try {
      body = JSON.parse(raw);
    } catch {
      return Response.json({ error: "Invalid JSON" }, { status: 400 });
    }
    if (!body.state || typeof body.state !== "object") {
      return Response.json({ error: "Missing state object" }, { status: 400 });
    }
    const saved = await backbone.users.upsertAppState(
      backbone.manifest.appId,
      user.id,
      body.state,
      typeof body.schemaVersion === "number" ? body.schemaVersion : 1,
    );
    return Response.json({ saved: true, updatedAt: saved.updatedAt });
  };

  return { GET, PATCH, PUT };
}

/**
 * Staff/Admin user operations (`GET`, `POST` /api/saas/admin/users).
 * All actions write an immutable receipt to `saas_audit_log`.
 */
export function createAdminUsersHandlers<TState>(backbone: SaasBackbone<TState>) {
  const verifyAdmin = async (request: Request) => {
    const { user, profile, suspended } = await resolveRequestUser(request, { userRepo: backbone.users });
    if (suspended || !isAdminIdentity(user, profile)) return null;
    return user;
  };

  const GET = async (request: Request): Promise<Response> => {
    const admin = await verifyAdmin(request);
    if (!admin) return Response.json({ error: "Admin access required." }, { status: 403 });
    const users = await backbone.users.listUsers(100);
    const audits = await backbone.users.listAuditLogs(backbone.manifest.appId, 25);
    return Response.json({ appId: backbone.manifest.appId, users, audits });
  };

  const POST = async (request: Request): Promise<Response> => {
    const admin = await verifyAdmin(request);
    if (!admin) return Response.json({ error: "Admin access required." }, { status: 403 });
    const body = (await request.json().catch(() => ({}))) as {
      action?: "grant_plan" | "revoke_plan" | "suspend" | "unsuspend";
      targetUserId?: string;
      planId?: string;
    };
    const targetUserId = body.targetUserId;
    if (!targetUserId || !body.action) {
      return Response.json({ error: "targetUserId and action required." }, { status: 400 });
    }

    const paidPlan = backbone.manifest.plans.find((p) => p.isPaid);
    if (body.action === "grant_plan") {
      await backbone.repo.upsertSubscription({
        appId: backbone.manifest.appId,
        userId: targetUserId,
        planId: body.planId ?? paidPlan?.id ?? backbone.manifest.freePlanId,
        status: "active",
        currentPeriodEnd: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
        cancelAtPeriodEnd: false,
        updatedAt: new Date().toISOString(),
      });
    } else if (body.action === "revoke_plan") {
      await backbone.repo.upsertSubscription({
        appId: backbone.manifest.appId,
        userId: targetUserId,
        planId: backbone.manifest.freePlanId,
        status: "free",
        currentPeriodEnd: null,
        cancelAtPeriodEnd: false,
        updatedAt: new Date().toISOString(),
      });
    } else if (body.action === "suspend") {
      await backbone.users.setUserSuspension(targetUserId, new Date().toISOString());
    } else if (body.action === "unsuspend") {
      await backbone.users.setUserSuspension(targetUserId, null);
    }

    const actorHash = sha256Hex(admin.id).slice(0, 12);
    await backbone.users.appendAuditLog({
      appId: backbone.manifest.appId,
      actorHash,
      action: body.action,
      metadata: { targetUserId, planId: body.planId ?? null },
    });

    return Response.json({ ok: true, action: body.action, targetUserId });
  };

  return { GET, POST };
}

export function createCheckoutPostHandler<TState>(backbone: SaasBackbone<TState>) {
  return async function POST(request: Request): Promise<Response> {
    const { user, suspended } = await resolveRequestUser(request, { userRepo: backbone.users });
    if (suspended) return Response.json({ error: "Account suspended." }, { status: 403 });
    if (!user && backbone.billing.mode === "live") {
      return Response.json({ error: "Sign in required to upgrade." }, { status: 401 });
    }
    const body = (await request.json().catch(() => ({}))) as { interval?: "monthly" | "yearly"; returnBaseUrl?: string };
    const interval = body.interval === "yearly" ? "yearly" : "monthly";
    const paidPlan = backbone.manifest.plans.find((p) => p.isPaid);
    const priceId = (interval === "yearly" ? paidPlan?.priceIds?.yearly : paidPlan?.priceIds?.monthly) ?? "price_sandbox";
    const baseUrl = body.returnBaseUrl ?? process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
    const userId = user?.id ?? "sandbox-user";
    const customerId = await backbone.repo.getCustomerId(backbone.manifest.appId, userId);

    const session = await backbone.billing.createCheckoutSession({
      appId: backbone.manifest.appId,
      userId,
      email: user?.email ?? null,
      priceId,
      successUrl: `${baseUrl}/pricing?checkout=success`,
      cancelUrl: `${baseUrl}/pricing?checkout=canceled`,
      customerId,
    });

    if (session.customerId) {
      await backbone.repo.upsertCustomer(backbone.manifest.appId, userId, user?.email ?? null, session.customerId);
    }
    return Response.json({ url: session.url, sessionId: session.sessionId, mode: backbone.billing.mode });
  };
}

export function createPortalPostHandler<TState>(backbone: SaasBackbone<TState>) {
  return async function POST(request: Request): Promise<Response> {
    const { user, suspended } = await resolveRequestUser(request, { userRepo: backbone.users });
    if (suspended) return Response.json({ error: "Account suspended." }, { status: 403 });
    if (!user) return Response.json({ error: "Sign in required." }, { status: 401 });
    const customerId = await backbone.repo.getCustomerId(backbone.manifest.appId, user.id);
    if (!customerId) return Response.json({ error: "No active billing profile found." }, { status: 404 });
    const body = (await request.json().catch(() => ({}))) as { returnUrl?: string };
    const returnUrl = body.returnUrl ?? `${process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"}/pricing`;
    const portal = await backbone.billing.createBillingPortalSession({ customerId, returnUrl });
    return Response.json({ url: portal.url, mode: backbone.billing.mode });
  };
}

export function createBillingSyncPostHandler<TState>(backbone: SaasBackbone<TState>) {
  return async function POST(request: Request): Promise<Response> {
    const { user } = await resolveRequestUser(request, { userRepo: backbone.users });
    if (!user) {
      return Response.json({ entitlement: evaluateEntitlement(backbone.manifest, null), mode: backbone.billing.mode });
    }
    const customerId = await backbone.repo.getCustomerId(backbone.manifest.appId, user.id);
    const paidPlan = backbone.manifest.plans.find((p) => p.isPaid);
    if (customerId && paidPlan) {
      const sub = await backbone.billing.syncCustomerSubscription({
        appId: backbone.manifest.appId,
        userId: user.id,
        customerId,
        defaultPaidPlanId: paidPlan.id,
        freePlanId: backbone.manifest.freePlanId,
      });
      await backbone.repo.upsertSubscription(sub);
      return Response.json({ entitlement: evaluateEntitlement(backbone.manifest, sub), mode: backbone.billing.mode });
    }
    const existing = await backbone.repo.getSubscription(backbone.manifest.appId, user.id);
    return Response.json({ entitlement: evaluateEntitlement(backbone.manifest, existing), mode: backbone.billing.mode });
  };
}

export function createStripeWebhookPostHandler<TState>(backbone: SaasBackbone<TState>) {
  return async function POST(request: Request): Promise<Response> {
    const secret = process.env.STRIPE_WEBHOOK_SECRET ?? "";
    const payload = await request.text();
    const sigHeader = request.headers.get("stripe-signature");

    if (secret) {
      const check = verifyStripeWebhookSignature(payload, sigHeader, secret);
      if (!check.valid) return Response.json({ error: check.reason ?? "Invalid signature" }, { status: 400 });
    } else if (backbone.billing.mode === "live") {
      return Response.json({ error: "STRIPE_WEBHOOK_SECRET is missing" }, { status: 500 });
    }

    let event: { id?: string; type?: string; data?: { object?: Record<string, unknown> } };
    try {
      event = JSON.parse(payload);
    } catch {
      return Response.json({ error: "Invalid JSON" }, { status: 400 });
    }
    const eventId = event.id ?? "";
    const eventType = event.type ?? "unknown";
    if (!eventId) return Response.json({ error: "Missing event id" }, { status: 400 });

    if (await backbone.webhooks.hasProcessed(eventId)) {
      return Response.json({ received: true, duplicate: true });
    }

    const obj = event.data?.object ?? {};
    const customerId = typeof obj.customer === "string" ? obj.customer : null;
    const meta = (obj.metadata ?? {}) as Record<string, unknown>;
    const metaUserId = typeof meta.user_id === "string" ? meta.user_id : typeof obj.client_reference_id === "string" ? obj.client_reference_id : null;
    const paidPlan = backbone.manifest.plans.find((p) => p.isPaid);

    if (customerId && paidPlan) {
      const userId = metaUserId ?? (await backbone.repo.findUserByCustomerId(backbone.manifest.appId, customerId));
      if (userId) {
        await backbone.repo.upsertCustomer(backbone.manifest.appId, userId, null, customerId);
        const canonical = await backbone.billing.syncCustomerSubscription({
          appId: backbone.manifest.appId,
          userId,
          customerId,
          defaultPaidPlanId: paidPlan.id,
          freePlanId: backbone.manifest.freePlanId,
        });
        await backbone.repo.upsertSubscription(canonical);
      }
    }

    await backbone.webhooks.markProcessed(eventId, backbone.manifest.appId, eventType);
    return Response.json({ received: true, eventType });
  };
}

export function createZombieSafeDeletePostHandler<TState>(
  backbone: SaasBackbone<TState>,
  hooks?: { beforeAuthDelete?: (userId: string) => Promise<void> },
) {
  return async function POST(request: Request): Promise<Response> {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceKey) {
      return Response.json({ ok: true, mode: "local", subscriptionsCanceled: 0 });
    }
    const { user } = await resolveRequestUser(request, { userRepo: backbone.users });
    if (!user) return Response.json({ error: "Missing or invalid authorization token" }, { status: 401 });

    // Cancel active Stripe subscriptions FIRST to prevent zombie billing after deletion.
    let subscriptionsCanceled = 0;
    const customerId = await backbone.repo.getCustomerId(backbone.manifest.appId, user.id);
    if (customerId) {
      subscriptionsCanceled = await backbone.billing.cancelActiveSubscriptions(customerId);
    }

    if (hooks?.beforeAuthDelete) await hooks.beforeAuthDelete(user.id);
    const deleted = await deleteSupabaseAuthUser(user.id);
    if (!deleted) {
      return Response.json({ ok: false, error: "Could not delete auth user" }, { status: 500 });
    }
    return Response.json({ ok: true, mode: "cloud", subscriptionsCanceled });
  };
}

/**
 * Omni-store RevenueCat webhook handler (`POST /api/saas/billing/revenuecat`).
 * Unifies Apple App Store IAP & Google Play Billing into `saas_subscriptions`.
 */
export function createRevenueCatWebhookPostHandler<TState>(backbone: SaasBackbone<TState>) {
  return async function POST(request: Request): Promise<Response> {
    const secret = process.env.REVENUECAT_WEBHOOK_SECRET ?? "";
    if (secret && !verifyWebhookBearerSecret(request.headers.get("authorization"), secret)) {
      return Response.json({ error: "Invalid webhook authorization" }, { status: 401 });
    }
    const body = await request.json().catch(() => null);
    const paidPlan = backbone.manifest.plans.find((p) => p.isPaid);
    if (!body || !paidPlan) return Response.json({ error: "Invalid payload" }, { status: 400 });

    const { eventId, eventType, record } = normalizeRevenueCatWebhookEvent(body, {
      appId: backbone.manifest.appId,
      defaultPaidPlanId: paidPlan.id,
      freePlanId: backbone.manifest.freePlanId,
    });
    if (!eventId) return Response.json({ error: "Missing event id" }, { status: 400 });
    if (await backbone.webhooks.hasProcessed(eventId)) {
      return Response.json({ received: true, duplicate: true });
    }
    if (record) {
      await backbone.repo.upsertSubscription(record);
    }
    await backbone.webhooks.markProcessed(eventId, backbone.manifest.appId, eventType);
    return Response.json({ received: true, eventType, provider: record?.provider ?? null });
  };
}

/**
 * Mandatory Apple Guideline 3.1.1 & Google Play Restore Purchases endpoint
 * (`POST /api/saas/billing/restore`).
 */
export function createRestorePurchasesPostHandler<TState>(backbone: SaasBackbone<TState>) {
  return async function POST(request: Request): Promise<Response> {
    const { user, suspended } = await resolveRequestUser(request, { userRepo: backbone.users });
    if (suspended) return Response.json({ error: "Account suspended." }, { status: 403 });
    if (!user) return Response.json({ restored: false, provider: "none", entitlement: evaluateEntitlement(backbone.manifest, null) });

    const customerId = await backbone.repo.getCustomerId(backbone.manifest.appId, user.id);
    const paidPlan = backbone.manifest.plans.find((p) => p.isPaid);
    if (customerId && paidPlan && backbone.billing.mode === "live") {
      const synced = await backbone.billing.syncCustomerSubscription({
        appId: backbone.manifest.appId,
        userId: user.id,
        customerId,
        defaultPaidPlanId: paidPlan.id,
        freePlanId: backbone.manifest.freePlanId,
      });
      await backbone.repo.upsertSubscription(synced);
    }

    const sub = await backbone.repo.getSubscription(backbone.manifest.appId, user.id);
    const entitlement = evaluateEntitlement(backbone.manifest, sub);
    return Response.json({
      restored: entitlement.isPaid,
      provider: sub?.provider ?? "none",
      entitlement,
    });
  };
}

/**
 * iOS Universal Links & Shared Web Credentials (`/.well-known/apple-app-site-association`).
 */
export function createAppleAppSiteAssociationGetHandler(config?: {
  teamId?: string;
  bundleId?: string;
  paths?: string[];
}) {
  return async function GET(): Promise<Response> {
    const teamId = config?.teamId ?? process.env.APPLE_TEAM_ID ?? "TEAMID";
    const bundleId = config?.bundleId ?? process.env.APPLE_BUNDLE_ID ?? "app.example.mobile";
    const appID = `${teamId}.${bundleId}`;
    return Response.json(
      {
        applinks: {
          details: [
            {
              appIDs: [appID],
              components: (config?.paths ?? ["/api/auth/callback*", "/login*", "/pricing*"]).map((path) => ({ "/": path })),
            },
          ],
        },
        webcredentials: { apps: [appID] },
      },
      { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=3600" } },
    );
  };
}

/**
 * Android App Links & Google Play TWA (`/.well-known/assetlinks.json`).
 */
export function createAndroidAssetLinksGetHandler(config?: {
  packageName?: string;
  sha256Fingerprints?: string[];
}) {
  return async function GET(): Promise<Response> {
    const packageName = config?.packageName ?? process.env.ANDROID_PACKAGE_NAME ?? "app.example.mobile";
    const raw = process.env.ANDROID_SHA256_CERT_FINGERPRINTS ?? "";
    const fingerprints =
      config?.sha256Fingerprints ??
      raw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    return Response.json(
      [
        {
          relation: ["delegate_permission/common.handle_all_urls", "delegate_permission/common.get_login_creds"],
          target: {
            namespace: "android_app",
            package_name: packageName,
            sha256_cert_fingerprints: fingerprints,
          },
        },
      ],
      { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=3600" } },
    );
  };
}
