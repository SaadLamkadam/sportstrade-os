# `@saas/backbone` -- Portable Multi-App SaaS Engine

Zero-coupling, multi-app SaaS infrastructure designed to be copied or workspace-linked into **any** Next.js 16 / TypeScript app in under 5 minutes.

## Modules
- **`@saas/backbone/core`** -- Manifest, plan tiers, capability auto-detection (`live` vs `local-fallback`).
- **`@saas/backbone/auth`** -- Unified Cookie + Bearer resolver with immediate suspension enforcement, `UserDirectoryRepository` (`saas_users`, `saas_app_states`, `saas_audit_log`), field-level CRDT state merger (`mergeAppState`), OTP/OAuth/password-reset helpers, and GDPR deletion.
- **`@saas/backbone/client`** -- Drop-in browser SDK (`createSaasBrowserClient`) with `@supabase/ssr` cookies, Password, OAuth, **in-page 6-digit OTP verification**, Forgot/Reset password, Sign-out all devices (`global`), and cloud-state merge.
- **`@saas/backbone/ui`** -- Themeable drop-in `<SaasAuthCard />` (5 auth modes + offline guest fallback) and `<SaasAccountSecurityCard />` (plan badge, dunning warning, password change, sign-out all devices, export & GDPR delete).
- **`@saas/backbone/billing`** -- Zero-SDK Stripe Checkout/Portal/Subscriptions adapter, RFC HMAC-SHA256 webhook verification with replay window, idempotency ledger, single-truth sync, and zombie-billing-free cancellation.
- **`@saas/backbone/entitlements`** -- Server-verified feature & quota evaluator with 3-day `past_due` dunning grace and cross-app bundle support (`bundlePlanIds`).
- **`@saas/backbone/shield`** -- Sliding-window rate limiter + daily AI cost circuit breaker (Upstash Redis in prod, in-memory in local dev/CI).
- **`@saas/backbone/lifecycle`** -- Idempotent transactional email/push outbox (Resend or dry-run).
- **`@saas/backbone/next`** -- 1-line Next.js 16 route & proxy factories (`createSaasSessionProxy`, `createAuthCallbackGetHandler`, `createAuthGuardPostHandler`, `createUserHandlers`, `createAdminUsersHandlers`, `createMeGetHandler`, `createCheckoutPostHandler`, `createPortalPostHandler`, `createBillingSyncPostHandler`, `createStripeWebhookPostHandler`, `createZombieSafeDeletePostHandler`).
- **`@saas/backbone/certifier`** -- Deterministic 100-point 6-pillar certifier (`npm run grade:saas`).

## Quickstart for a New App
1. Copy `packages/saas-backbone/` into your repo (or link it in a monorepo).
2. Run `packages/saas-backbone/sql/001_saas_backbone.sql` in Supabase.
3. Create `src/lib/saas.ts` (server) and `src/lib/saas-client.ts` (browser) with a unique `appId`.
4. Mount the one-line routes under `src/app/api/saas/**` and `src/proxy.ts`.
5. Render `<SaasAuthCard client={appAuthClient} appName="YourApp" />` on `/login`.
6. Run `npm run grade:saas` to certify `100.0 / 100`.
