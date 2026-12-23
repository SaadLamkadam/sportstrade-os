import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { SaasAppManifest } from "./core";
import { isAdminIdentity, MemoryUserDirectoryRepo, mergeAppState, parseCookieHeader, resolveRequestUser } from "./auth";
import {
  MemorySubscriptionRepo,
  MemoryWebhookStore,
  SandboxBillingAdapter,
  signStripeWebhookPayload,
  verifyStripeWebhookSignature,
} from "./billing";
import { evaluateEntitlement } from "./entitlements";
import { SlidingWindowShield } from "./shield";
import { DryRunOutboxDriver, LifecycleOutbox } from "./lifecycle";
import { createAuthGuardPostHandler, createSaasBackbone } from "./next";

export interface SaasPillarGrade {
  id: string;
  name: string;
  weight: number;
  rawScore: number;
  weightedPoints: number;
  issues: string[];
}

export interface SaasCertificate {
  overallScore: number;
  band: "S-TIER SAAS CERTIFIED" | "A PRODUCTION READY" | "B SOLID" | "C FRAGILE";
  pillars: SaasPillarGrade[];
  generatedAt: string;
}

const TEST_MANIFEST: SaasAppManifest = {
  appId: "certifier-app",
  appName: "Certifier App",
  freePlanId: "free",
  bundlePlanIds: ["creator_bundle"],
  pastDueGraceDays: 3,
  guestQuotas: { ai_daily: 3 },
  plans: [
    { id: "free", label: "Free", features: ["core"], quotas: { ai_daily: 10 }, isPaid: false },
    { id: "pro", label: "Pro", features: ["core", "unlimited_ai"], quotas: { ai_daily: 500 }, isPaid: true },
  ],
};

/**
 * Deterministic 100-point grader certifying the portable @saas/backbone engine
 * across 6 production SaaS pillars (Billing + Complete Login/User Lifecycle).
 */
export async function certifySaasBackbone(rootDir = process.cwd()): Promise<SaasCertificate> {
  const pkgSrc = resolve(rootDir, "packages/saas-backbone/src");
  const pkgJsonPath = resolve(rootDir, "packages/saas-backbone/package.json");
  const sqlFile = resolve(rootDir, "packages/saas-backbone/sql/001_saas_backbone.sql");
  const readmeFile = resolve(rootDir, "packages/saas-backbone/README.md");

  // Pillar 1: Multi-App Portability & Zero App Coupling (20 pts)
  const p1Issues: string[] = [];
  let p1 = 100;
  if (!existsSync(pkgSrc) || !existsSync(readmeFile) || !existsSync(pkgJsonPath)) {
    p1 -= 50;
    p1Issues.push("Missing packages/saas-backbone/src, package.json, or README.md");
  } else {
    const pkgJson = JSON.parse(readFileSync(pkgJsonPath, "utf8")) as { exports?: Record<string, string> };
    if (!pkgJson.exports?.["./client"] || !pkgJson.exports?.["./ui"]) {
      p1 -= 20;
      p1Issues.push("package.json missing ./client or ./ui exports");
    }
    const files = readdirSync(pkgSrc).filter((f) => (f.endsWith(".ts") || f.endsWith(".tsx")) && f !== "certifier.ts");
    const forbidden = ["sayso", "hearts", "streakFreezes", "lessonProgress", "@/stores", "@/components"];
    for (const file of files) {
      const text = readFileSync(resolve(pkgSrc, file), "utf8");
      for (const word of forbidden) {
        if (text.includes(word)) {
          p1 -= 20;
          p1Issues.push(`Coupling leak in ${file}: contains "${word}"`);
        }
      }
    }
  }
  p1 = Math.max(0, p1);

  // Pillar 2: Complete Auth & User Lifecycle (20 pts)
  const p2Issues: string[] = [];
  let p2 = 100;
  if (!existsSync(resolve(rootDir, "src/proxy.ts"))) {
    p2 -= 20;
    p2Issues.push("Missing Next.js 16 src/proxy.ts");
  }
  const uiPath = resolve(pkgSrc, "ui.tsx");
  if (!existsSync(uiPath)) {
    p2 -= 25;
    p2Issues.push("Missing portable SaasAuthCard (ui.tsx)");
  } else {
    const uiSrc = readFileSync(uiPath, "utf8");
    const requiredModes = ["signin", "signup", "otp", "forgot", "reset", "Sign out all devices"];
    for (const token of requiredModes) {
      if (!uiSrc.includes(token)) {
        p2 -= 10;
        p2Issues.push(`ui.tsx missing "${token}" flow`);
      }
    }
  }
  const parsed = parseCookieHeader("sb-test-auth-token=abc123; theme=dark");
  if (parsed.length !== 2 || parsed[0].name !== "sb-test-auth-token") {
    p2 -= 15;
    p2Issues.push("parseCookieHeader failed to parse Supabase session cookies");
  }
  const userRepo = new MemoryUserDirectoryRepo();
  await userRepo.upsertUserProfile({ userId: "u-susp", email: "s@test.dev" });
  await userRepo.setUserSuspension("u-susp", new Date().toISOString());
  const suspCheck = await resolveRequestUser(new Request("http://localhost/test", { headers: { authorization: "Bearer valid" } }), {
    userRepo,
    verifier: async () => ({ id: "u-susp", email: "s@test.dev" }),
  });
  if (!suspCheck.suspended || suspCheck.user !== null) {
    p2 -= 20;
    p2Issues.push("Suspended account was not immediately blocked on request resolution");
  }
  const merged = mergeAppState(
    { points: 120, tags: ["a", "b"], scores: { x: 80, y: 40 }, items: [{ id: "1", v: "local" }], updatedAt: 10 },
    { points: 90, tags: ["b", "c"], scores: { x: 60, y: 75 }, items: [{ id: "2", v: "remote" }], updatedAt: 20 },
    { points: "max", tags: "union", scores: { kind: "recordMax" }, items: { kind: "unionByKey", key: "id" } },
  );
  if (merged.points !== 120 || merged.tags.length !== 3 || merged.scores.x !== 80 || merged.scores.y !== 75 || merged.items.length !== 2) {
    p2 -= 30;
    p2Issues.push("CRDT mergeAppState dropped offline/cloud data");
  }
  p2 = Math.max(0, p2);

  // Pillar 3: Billing HMAC Security, Replay Immunity & Idempotency (20 pts)
  const p3Issues: string[] = [];
  let p3 = 100;
  const secret = "whsec_cert_secret_123";
  const payload = JSON.stringify({ id: "evt_1", type: "customer.subscription.updated" });
  const nowSec = 1_700_000_000;
  const validSig = signStripeWebhookPayload(payload, secret, nowSec);
  if (!verifyStripeWebhookSignature(payload, validSig, secret, 300, nowSec).valid) {
    p3 -= 35;
    p3Issues.push("Valid Stripe HMAC signature rejected");
  }
  if (verifyStripeWebhookSignature(payload, "t=1700000000,v1=deadbeef", secret, 300, nowSec).valid) {
    p3 -= 40;
    p3Issues.push("Forged Stripe webhook signature accepted");
  }
  if (verifyStripeWebhookSignature(payload, signStripeWebhookPayload(payload, secret, nowSec - 600), secret, 300, nowSec).valid) {
    p3 -= 25;
    p3Issues.push("Stale replay webhook accepted outside 300s tolerance");
  }
  const whStore = new MemoryWebhookStore();
  await whStore.markProcessed("evt_1", "certifier-app", "sub.updated");
  if (!(await whStore.hasProcessed("evt_1"))) {
    p3 -= 25;
    p3Issues.push("Webhook idempotency store failed duplicate check");
  }
  p3 = Math.max(0, p3);

  // Pillar 4: Entitlements, 3-Day Dunning Grace & Bundle Support (15 pts)
  const p4Issues: string[] = [];
  let p4 = 100;
  const nowMs = Date.UTC(2026, 11, 23);
  const inGrace = evaluateEntitlement(
    TEST_MANIFEST,
    { appId: "certifier-app", userId: "u1", planId: "pro", status: "past_due", currentPeriodEnd: new Date(nowMs - 24 * 3600_000).toISOString(), updatedAt: new Date(nowMs).toISOString() },
    nowMs,
  );
  if (!inGrace.isPaid || !inGrace.billingWarning) {
    p4 -= 35;
    p4Issues.push("past_due subscription within 3-day grace window lost paid access or warning");
  }
  const expiredGrace = evaluateEntitlement(
    TEST_MANIFEST,
    { appId: "certifier-app", userId: "u1", planId: "pro", status: "past_due", currentPeriodEnd: new Date(nowMs - 5 * 24 * 3600_000).toISOString(), updatedAt: new Date(nowMs).toISOString() },
    nowMs,
  );
  if (expiredGrace.isPaid) {
    p4 -= 35;
    p4Issues.push("past_due subscription past grace window still granted paid access");
  }
  const bundle = evaluateEntitlement(
    TEST_MANIFEST,
    { appId: "certifier-app", userId: "u2", planId: "creator_bundle", status: "active", currentPeriodEnd: new Date(nowMs + 86400_000).toISOString(), updatedAt: new Date(nowMs).toISOString() },
    nowMs,
  );
  if (!bundle.isPaid || !bundle.features.unlimited_ai) {
    p4 -= 30;
    p4Issues.push("Cross-app bundle plan failed to unlock primary paid tier");
  }
  p4 = Math.max(0, p4);

  // Pillar 5: Brute-Force Auth Shield, Rate-Limit, Cost Cap & Outbox Dedupe (15 pts)
  const p5Issues: string[] = [];
  let p5 = 100;
  const shield = new SlidingWindowShield();
  const r1 = await shield.consume({ appId: "a", subjectKey: "ip:1", metric: "ai", limit: 2, nowMs });
  const r2 = await shield.consume({ appId: "a", subjectKey: "ip:1", metric: "ai", limit: 2, nowMs });
  const r3 = await shield.consume({ appId: "a", subjectKey: "ip:1", metric: "ai", limit: 2, nowMs });
  if (!r1.allowed || !r2.allowed || r3.allowed || r3.fallback !== "heuristic") {
    p5 -= 35;
    p5Issues.push("SlidingWindowShield failed rate limit or heuristic fallback");
  }
  const bb = createSaasBackbone(TEST_MANIFEST, { env: {} });
  const guard = createAuthGuardPostHandler(bb);
  const resetStatuses: number[] = [];
  for (let i = 0; i < 6; i++) {
    const res = await guard(new Request("http://localhost/api/saas/auth", {
      method: "POST",
      body: JSON.stringify({ action: "forgot-password", email: "user@example.com" }),
    }));
    resetStatuses.push(res.status);
  }
  if (!resetStatuses.every((s) => s === 200)) {
    p5 -= 25;
    p5Issues.push("forgot-password guard leaked status differences (enumeration risk)");
  }
  const b1 = await shield.consume({ appId: "b", subjectKey: "u:1", metric: "ai", limit: 100, estimatedCostUsd: 0.6, dailyBudgetUsd: 1.0, nowMs });
  const b2 = await shield.consume({ appId: "b", subjectKey: "u:1", metric: "ai", limit: 100, estimatedCostUsd: 0.6, dailyBudgetUsd: 1.0, nowMs });
  if (!b1.allowed || b2.allowed || b2.reason !== "budget_cap") {
    p5 -= 20;
    p5Issues.push("SlidingWindowShield failed daily AI budget circuit breaker");
  }
  const outbox = new LifecycleOutbox(new DryRunOutboxDriver());
  const o1 = await outbox.enqueue({ appId: "a", dedupeKey: "wk-1", channel: "email", recipient: "x@y.com", text: "hi" });
  const o2 = await outbox.enqueue({ appId: "a", dedupeKey: "wk-1", channel: "email", recipient: "x@y.com", text: "hi" });
  if (!o1.queued || !o2.deduplicated) {
    p5 -= 20;
    p5Issues.push("LifecycleOutbox failed idempotent deduplication");
  }
  p5 = Math.max(0, p5);

  // Pillar 6: 2026 RLS, Trigger REVOKE EXECUTE, Admin Audit & Zombie-Safe Delete (10 pts)
  const p6Issues: string[] = [];
  let p6 = 100;
  if (!existsSync(sqlFile)) {
    p6 -= 50;
    p6Issues.push("Missing packages/saas-backbone/sql/001_saas_backbone.sql");
  } else {
    const sql = readFileSync(sqlFile, "utf8");
    const requiredSql = [
      "create table if not exists public.saas_users",
      "create table if not exists public.saas_app_states",
      "revoke execute on function public.saas_handle_new_auth_user() from public, anon, authenticated",
      "(select auth.uid()) = user_id",
    ];
    for (const clause of requiredSql) {
      if (!sql.includes(clause)) {
        p6 -= 20;
        p6Issues.push(`SQL schema missing required hardening clause: ${clause}`);
      }
    }
    if (sql.includes("auth.role()")) {
      p6 -= 25;
      p6Issues.push("SQL schema uses deprecated auth.role()");
    }
  }
  if (isAdminIdentity({ id: "u-normal", email: "user@example.com" }, null, { ADMIN_EMAILS: "admin@example.com" })) {
    p6 -= 25;
    p6Issues.push("Non-admin incorrectly granted admin identity");
  }
  const adapter = new SandboxBillingAdapter();
  const repo = new MemorySubscriptionRepo();
  await repo.upsertCustomer("a", "u1", "x@y.com", "cus_test");
  await adapter.cancelActiveSubscriptions("cus_test");
  if (!adapter.canceledCustomers.includes("cus_test")) {
    p6 -= 25;
    p6Issues.push("Zombie-billing subscription cancel failed");
  }
  p6 = Math.max(0, p6);

  const pillars: SaasPillarGrade[] = [
    { id: "portability", name: "Multi-App Portability & Zero Coupling", weight: 20, rawScore: p1, weightedPoints: Math.round((p1 / 100) * 20 * 10) / 10, issues: p1Issues },
    { id: "auth-merge", name: "Auth, User Directory, UI & CRDT Merge", weight: 20, rawScore: p2, weightedPoints: Math.round((p2 / 100) * 20 * 10) / 10, issues: p2Issues },
    { id: "billing-hmac", name: "Billing HMAC, Replay & Idempotency", weight: 20, rawScore: p3, weightedPoints: Math.round((p3 / 100) * 20 * 10) / 10, issues: p3Issues },
    { id: "entitlements", name: "Entitlements, Grace Window & Bundles", weight: 15, rawScore: p4, weightedPoints: Math.round((p4 / 100) * 15 * 10) / 10, issues: p4Issues },
    { id: "shield-outbox", name: "Auth Brute-Force Shield, Cost Cap & Outbox", weight: 15, rawScore: p5, weightedPoints: Math.round((p5 / 100) * 15 * 10) / 10, issues: p5Issues },
    { id: "rls-gdpr", name: "2026 RLS, Trigger Security & Zombie-Safe Delete", weight: 10, rawScore: p6, weightedPoints: Math.round((p6 / 100) * 10 * 10) / 10, issues: p6Issues },
  ];

  const overallScore = Math.round(pillars.reduce((sum, p) => sum + p.weightedPoints, 0) * 10) / 10;
  const band: SaasCertificate["band"] =
    overallScore >= 95 ? "S-TIER SAAS CERTIFIED" : overallScore >= 85 ? "A PRODUCTION READY" : overallScore >= 75 ? "B SOLID" : "C FRAGILE";

  return { overallScore, band, pillars, generatedAt: new Date().toISOString() };
}
