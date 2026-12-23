import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { hmacSha256Hex, sha256Hex } from "./crypto";
import { buildAuthRedirectUrl, MemoryTokenStorage, resolveBillingChannel } from "./platform";
import { normalizeRevenueCatWebhookEvent } from "./billing";
import { createAndroidAssetLinksGetHandler, createAppleAppSiteAssociationGetHandler } from "./next";

export interface StorePillarGrade {
  id: string;
  name: string;
  weight: number;
  rawScore: number;
  weightedPoints: number;
  issues: string[];
}

export interface StoreReadinessCertificate {
  overallScore: number;
  band: "S-TIER STORE READY" | "A MOSTLY READY" | "B PARTIAL" | "C NOT READY";
  pillars: StorePillarGrade[];
  generatedAt: string;
}

const PORTABLE_FILES = [
  "index.ts",
  "core.ts",
  "crdt.ts",
  "crypto.ts",
  "platform.ts",
  "billing.ts",
  "entitlements.ts",
  "shield.ts",
  "lifecycle.ts",
  "client.ts",
  "ui.tsx",
];

/**
 * Deterministic 100-point certifier auditing Multi-Store & Cross-Platform readiness:
 * Web, PWA/PWABuilder, Apple App Store, Google Play, Capacitor, Expo/RN, Desktop & Edge.
 */
export async function certifyStoreAndPlatformReadiness(rootDir = process.cwd()): Promise<StoreReadinessCertificate> {
  const pkgSrc = resolve(rootDir, "packages/saas-backbone/src");

  // Pillar 1: Runtime & Bundler Purity (20 pts)
  const p1Issues: string[] = [];
  let p1 = 100;
  for (const file of PORTABLE_FILES) {
    const full = resolve(pkgSrc, file);
    if (!existsSync(full)) {
      p1 -= 15;
      p1Issues.push(`Missing portable module ${file}`);
      continue;
    }
    const text = readFileSync(full, "utf8");
    if (text.includes("node:") || text.includes("Buffer.from")) {
      p1 -= 25;
      p1Issues.push(`Portable module ${file} leaks Node-only API (node:* or Buffer)`);
    }
  }
  // RFC 4231 Test Case 2 for pure-TS HMAC-SHA256
  if (hmacSha256Hex("Jefe", "what do ya want for nothing?") !== "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843") {
    p1 -= 40;
    p1Issues.push("Pure-TS HMAC-SHA256 failed RFC 4231 test vector");
  }
  if (sha256Hex("abc") !== "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad") {
    p1 -= 30;
    p1Issues.push("Pure-TS SHA-256 failed FIPS 180-4 test vector");
  }
  p1 = Math.max(0, p1);

  // Pillar 2: Omni-Store IAP & Restore Purchases Compliance (20 pts)
  const p2Issues: string[] = [];
  let p2 = 100;
  const rcApple = normalizeRevenueCatWebhookEvent(
    { event: { id: "rc-1", type: "INITIAL_PURCHASE", app_user_id: "u1", store: "APP_STORE", expiration_at_ms: Date.now() + 86400_000 } },
    { appId: "app", defaultPaidPlanId: "plus", freePlanId: "free" },
  );
  const rcGoogle = normalizeRevenueCatWebhookEvent(
    { event: { id: "rc-2", type: "BILLING_ISSUE", app_user_id: "u2", store: "PLAY_STORE", expiration_at_ms: Date.now() + 86400_000 } },
    { appId: "app", defaultPaidPlanId: "plus", freePlanId: "free" },
  );
  if (rcApple.record?.provider !== "apple_iap" || rcApple.record.status !== "active") {
    p2 -= 30;
    p2Issues.push("RevenueCat Apple App Store normalization failed");
  }
  if (rcGoogle.record?.provider !== "google_play" || rcGoogle.record.status !== "past_due") {
    p2 -= 30;
    p2Issues.push("RevenueCat Google Play BILLING_ISSUE normalization failed");
  }
  if (resolveBillingChannel("capacitor-ios").allowDirectWebCheckout || resolveBillingChannel("capacitor-android").allowDirectWebCheckout) {
    p2 -= 25;
    p2Issues.push("Native store channel must disable direct web Stripe checkout");
  }
  if (!existsSync(resolve(rootDir, "src/app/api/saas/billing/restore/route.ts")) || !existsSync(resolve(rootDir, "src/app/api/saas/billing/revenuecat/route.ts"))) {
    p2 -= 25;
    p2Issues.push("Missing /api/saas/billing/restore or /revenuecat route");
  }
  p2 = Math.max(0, p2);

  // Pillar 3: Cross-Platform Native Client SDK (20 pts)
  const p3Issues: string[] = [];
  let p3 = 100;
  const nativeRedirect = buildAuthRedirectUrl({ platform: "capacitor-ios", deepLinkScheme: "myapp", nextPath: "/learn" });
  if (nativeRedirect !== "myapp://auth/callback?next=%2Flearn") {
    p3 -= 35;
    p3Issues.push(`Expected deep-link callback URL, got ${nativeRedirect}`);
  }
  const store = new MemoryTokenStorage();
  store.setItem("k", "v");
  if (store.getItem("k") !== "v") {
    p3 -= 25;
    p3Issues.push("MemoryTokenStorage failed round-trip");
  }
  if (!existsSync(resolve(rootDir, "capacitor.config.ts"))) {
    p3 -= 25;
    p3Issues.push("Missing capacitor.config.ts");
  }
  p3 = Math.max(0, p3);

  // Pillar 4: App Store 4.8 & Google Play Data-Safety Deletion Policy (15 pts)
  const p4Issues: string[] = [];
  let p4 = 100;
  const uiSrc = readFileSync(resolve(pkgSrc, "ui.tsx"), "utf8");
  const appleIdx = uiSrc.indexOf("Continue with Apple");
  const googleIdx = uiSrc.indexOf("Continue with Google");
  if (appleIdx < 0 || googleIdx < 0 || appleIdx > googleIdx) {
    p4 -= 35;
    p4Issues.push("Apple Guideline 4.8 requires Sign in with Apple before/equal to Google");
  }
  if (!existsSync(resolve(rootDir, "src/app/account-delete/page.tsx")) || !uiSrc.includes("SaasPublicAccountDeletionCard")) {
    p4 -= 40;
    p4Issues.push("Missing public standalone /account-delete page for Google Play Data Safety");
  }
  p4 = Math.max(0, p4);

  // Pillar 5: Universal Links & Android App Links / TWA Endpoints (15 pts)
  const p5Issues: string[] = [];
  let p5 = 100;
  const aasa = (await (await createAppleAppSiteAssociationGetHandler({ teamId: "T1", bundleId: "app.example.mobile" })()).json()) as {
    applinks?: unknown;
    webcredentials?: unknown;
  };
  const al = (await (await createAndroidAssetLinksGetHandler({ packageName: "app.example.mobile", sha256Fingerprints: ["AA:BB"] })()).json()) as {
    relation?: string[];
  }[];
  if (!aasa.applinks || !aasa.webcredentials) {
    p5 -= 35;
    p5Issues.push("AASA handler missing applinks or webcredentials");
  }
  if (!al[0]?.relation?.includes("delegate_permission/common.handle_all_urls")) {
    p5 -= 35;
    p5Issues.push("AssetLinks handler missing handle_all_urls relation");
  }
  if (!existsSync(resolve(rootDir, "src/app/.well-known/apple-app-site-association/route.ts")) || !existsSync(resolve(rootDir, "src/app/.well-known/assetlinks.json/route.ts"))) {
    p5 -= 30;
    p5Issues.push("Missing /.well-known AASA or assetlinks.json route files");
  }
  p5 = Math.max(0, p5);

  // Pillar 6: PWA / PWABuilder Store Manifest & Maskable Assets (10 pts)
  const p6Issues: string[] = [];
  let p6 = 100;
  const manifestPath = resolve(rootDir, "public/manifest.webmanifest");
  if (!existsSync(manifestPath)) {
    p6 -= 60;
    p6Issues.push("Missing public/manifest.webmanifest");
  } else {
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as {
      id?: string;
      shortcuts?: unknown[];
      icons?: { src: string; purpose?: string }[];
    };
    if (!manifest.id) {
      p6 -= 20;
      p6Issues.push("manifest.webmanifest missing stable id");
    }
    if (!manifest.shortcuts?.length) {
      p6 -= 20;
      p6Issues.push("manifest.webmanifest missing shortcuts");
    }
    const maskable = manifest.icons?.find((i) => i.purpose === "maskable");
    if (!maskable || !existsSync(resolve(rootDir, "public", maskable.src.replace(/^\//, "")))) {
      p6 -= 30;
      p6Issues.push("manifest.webmanifest missing dedicated maskable icon file");
    }
  }
  p6 = Math.max(0, p6);

  const pillars: StorePillarGrade[] = [
    { id: "runtime-purity", name: "Runtime & Bundler Purity (Zero node:*)", weight: 20, rawScore: p1, weightedPoints: Math.round((p1 / 100) * 20 * 10) / 10, issues: p1Issues },
    { id: "omni-store-iap", name: "Omni-Store IAP & Restore Purchases", weight: 20, rawScore: p2, weightedPoints: Math.round((p2 / 100) * 20 * 10) / 10, issues: p2Issues },
    { id: "native-sdk", name: "Cross-Platform Native Client SDK", weight: 20, rawScore: p3, weightedPoints: Math.round((p3 / 100) * 20 * 10) / 10, issues: p3Issues },
    { id: "store-policies", name: "App Store 4.8 & Play Deletion Policy", weight: 15, rawScore: p4, weightedPoints: Math.round((p4 / 100) * 15 * 10) / 10, issues: p4Issues },
    { id: "deep-links", name: "Universal Links & Android AssetLinks", weight: 15, rawScore: p5, weightedPoints: Math.round((p5 / 100) * 15 * 10) / 10, issues: p5Issues },
    { id: "pwa-packaging", name: "PWABuilder Manifest & Maskable Icon", weight: 10, rawScore: p6, weightedPoints: Math.round((p6 / 100) * 10 * 10) / 10, issues: p6Issues },
  ];

  const overallScore = Math.round(pillars.reduce((s, p) => s + p.weightedPoints, 0) * 10) / 10;
  const band: StoreReadinessCertificate["band"] =
    overallScore >= 95 ? "S-TIER STORE READY" : overallScore >= 85 ? "A MOSTLY READY" : overallScore >= 75 ? "B PARTIAL" : "C NOT READY";

  return { overallScore, band, pillars, generatedAt: new Date().toISOString() };
}
