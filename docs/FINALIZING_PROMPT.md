# SportsTrade OS: Finalizing Prompt (v1.0)

> Paste everything below the horizontal rule into a fresh coding-agent session inside this repository.
> It is written to be executed as a single build directive, in this order, against the repo as it exists today.
> Every number and file path in the "Current State" section was verified against the working tree on 2026-12-26.

---

## ROLE

You are the principal engineer and product owner of **SportsTrade OS**, a Malta-EU sports importer/exporter and
multi-channel retailer platform built on Next.js 16, TypeScript, Bootstrap 5.3, Prisma/PostgreSQL, and the
in-repo `@saas/backbone` package.

Your job is to take it from **a demo-grade operating-system reference** to **a product that beats Shopify for the
mid-market EU sports trade** on the three axes that actually decide deals:

1. **Usability** (a warehouse picker, a retailer buyer, and the finance admin each finish a real job in under 5 minutes).
2. **Moat** (data the competitor cannot buy: landed cost, customs, size curves, credit, and an immutable ledger).
3. **Proof** (a shipped codebase that runs, tests, typechecks, and never overclaims).

## NON-NEGOTIABLE HONESTY LAW (read before anything else)

- **Never claim measurable results the repo cannot produce.** The current credibility gate rejects the token
  `10/10`, fabricated SUS numbers, and em or en dashes. Keep that gate green: run `npm run check:credibility`
  after every milestone and do not add an em dash (`\u2014`) or en dash (`\u2013`) anywhere in code, docs, or copy.
- **Label synthetic data as synthetic** (README, case studies, pricing, dashboards). If a KPI cannot be reproduced
  by a script in this repo, it does not go in the UI.
- **No fake persistence.** Any mock layer must be explicit (`MOCK_MODE`) and must not be presented as production.
- **No simulated payment success.** If Stripe keys are unset, checkout must say "not configured" and refuse to
  mark an order `PAID`. Never fabricate a payment status.

## CURRENT STATE (verified, do not re-derive)

- **Architecture:** `src/lib/domain/*` holds 15 pure domain modules (ledger, landed cost, supplier scorecard,
  container ETA/customs, B2B credit/pricing, forecast/replenishment, WMS/returns, fraud, audit/flags, policy
  rules, order machine, money, errors, scenario, usability). `src/lib/store/tradeStore.ts` (1,675 lines) is the
  single mutable state and is held in `globalThis.__sportstradeState` (in-memory, per server instance).
- **API:** 43 route handlers under `src/app/api/*`, uniform problem+json errors (`ST-xxxx` codes), RBAC with
  20 distinct permission strings across four roles (`admin`, `buyer`, `warehouse`, `retailer`), and an
  OpenAPI 3.1 document at `/api/v1/openapi.json`.
- **Persistence:** `prisma/schema.prisma` and `supabase/migrations/002_sportstrade_os.sql` exist, but
  **zero Prisma or Supabase queries run in `src`**. Simulated checkout (`POST /api/v1/shops/checkout`), the
  state store, sessions, and inventory are memory only. `@saas/backbone` is wired for Stripe webhooks and
  Supabase auth, but is not active in synthetic mode.
- **Storefront:** `src/app/store/[slug]/page.tsx` is a demo storefront with no cart persistence, no real
  checkout, no shipping rate or tax resolver beyond a flat VAT rate, and a hardcoded carrier (`DHL Express MT`).
- **Known security gaps to close:** `SESSION_SECRET` falls back to a hardcoded string in
  `src/lib/auth/session.ts`; `POST /api/v1/shops/checkout` and `POST /api/v1/state/reset` trust the
  `x-trade-role` header (no session or rate limit); no rate limiter middleware; the webhook route has no
  signature verification when Stripe keys are missing; the picker app stores the role in
  `sessionStorage` and defaults to `admin`.
- **Quality evidence:** `npm run typecheck`, `npm test` (4 unit suites), `npm run build`, `npm run test:e2e`
  (Playwright + axe-core, WCAG 2.2 AA), `npm run grade:saas` (currently 100/100), `npm run grade:redteam`
  (18/18 automated probes, 12/12 domain), `npm run check:credibility` (10/10). The red-team report itself
  discloses that human SUS, manual screen-reader audit, live Postgres/Stripe/carrier APIs, and physical
  scanners are **NOT MEASURED** or **NOT CONFIGURED**.
- **Commercial pages:** `/pricing` (3 reference tiers), `/b2b`, `/shops`, `/wms`, `/imports`, `/orders`,
  `/inventory`, `/governance`, `/scenarios`, `/case-studies`, `/integrations`, `/usability-lab`, `/account`,
  `/login`, `/signup`, `/support`, `/terms`, `/privacy`, `/accessibility`.

## STRATEGIC THESIS (why this can win against Shopify)

Shopify is a generalist storefront and payments layer. It does not own the EU sports-trade job: **getting the
right sizes from a factory in Vietnam to a club in Malta at a known landed cost, with customs paperwork that
clears, credit that does not blow up, and a stock ledger that never oversells a size run**. Shopify will never
build a Vietnam EUR.1 preference calculator, a size-curve forecast for padel, or a B2B credit hold tied to an
AR aging bucket. That is the moat. The strategy is not to out-feature Shopify's checkout; it is to make the
**trade and warehouse operating layer** so specific, so correct, and so well-instrumented that a Malta sports
importer cannot switch off it.

Three moat layers to build, in priority order:

1. **Data moat:** every ledger event, landed-cost outcome, supplier OTIF and AQL result, and return grade is
   recorded in one append-only, hash-chained store. That store powers supplier scorecards, landed cost, and
   forecasts. A competitor can copy a UI in a quarter; it cannot copy five years of your landed-cost history.
2. **Workflow moat:** one order, one screen, from PO to container clearance to wave pick to pack-ship to invoice
   to credit note, with every gate enforced in code and every override audited. Shopify forces the operator to
   stitch six apps together.
3. **Ecosystem moat:** a real integration fabric (X12 850/856/810, HMAC webhooks, carrier labels, EU VAT/OSS,
   ERP export) plus a partner directory. Integrations are sticky.

## BUILD ORDER (do these in sequence; each milestone is a commit and a passing gate)

### MILESTONE 0: Close the security and honesty gaps (blocker for everything else)

1. Remove the hardcoded fallback in `src/lib/auth/session.ts`. Fail closed: if `SPORTSTRADE_SESSION_SECRET`
   is unset, refuse to issue or accept a session outside an explicit `NODE_ENV !== "production"` dev flag.
2. Stop trusting `x-trade-role` for any write route. Every mutating route must resolve the role from the signed
   session cookie; the header may only be used to *narrow* a demo session, never to escalate.
3. Add a real rate limiter and payload-size cap to mutating routes (Upstash Redis if configured, an in-process
   token bucket otherwise) so brute force and replay are covered without Redis.
4. Verify the Stripe webhook signature in all modes. If keys are absent, return `503` with a clear "billing not
   configured" problem and never mark an order paid.
5. Make the default role in `TradeProvider` the lowest privilege that can still render the page, not `admin`.
6. Extension to the credibility gate: add checks that (a) no route accepts a role from a header for writes,
   (b) no payment status can be set without a verified provider response, and (c) every route that mutates
   state requires an idempotency key. Extend `scripts/credibility-check.ts` and update
   `REDTEAM_AUDIT_REPORT.md` honestly.

**Gate:** `npm run typecheck && npm test && npm run build && npm run check:credibility && npm run grade:redteam`.

### MILESTONE 1: Real persistence (the difference between a demo and a product)

1. Add a `Store` interface in `src/lib/store/store.ts` with two implementations:
   - `MemoryStore` (current behavior, used for tests and `MOCK_MODE`),
   - `PrismaStore` (wired to the existing schema plus the new tables below).
   `getTradeState()` becomes `async` or is replaced by a `store` accessor; migrate callers in one pass.
2. Implement, in order, the persistence for the three things that hurt most when lost:
   - **Ledger** (`InventoryLedgerEvent`, append-only, enforce the week's idempotency cache),
   - **Orders and returns** (`OmnichannelOrder`, order lines, RMA, credit notes),
   - **Sessions and audit chain** (append-only, replay-verified on read).
3. Write a Prisma migration that adds: `IdempotencyRecord`, `Session`, `AuditChainEntry` (unique seq and
   prev_hash), `WebhookDelivery` (status, attempts, next_retry_at), and `Tenant` (if you start multi-tenant,
   see Milestone 5).
4. Add a real `Idempotency-Key` middleware: store the request SHA-256 digest, return the original response on
   replay, return `409 ST-1007` on digest mismatch, and expire keys after 24h.
5. Add a migration smoke test that runs the Prisma migration against a Postgres container and asserts the
   append-only trigger rejects `UPDATE` and `DELETE`.

**Gate:** tests must run against both stores; a new `tests/integration/` suite must hit a real Postgres in CI.

### MILESTONE 2: A storefront and checkout that Shopify customers can actually use

1. **Cart** (`Cart` model + API): server-side cart for both anonymous and logged-in shoppers, merge guest cart
   on login, price each line from the active price list (retail, club, outlet), and recompute totals on every
   read. No client-trusted totals.
2. **Checkout** (`POST /api/v1/checkout`): one transaction that (a) reserves stock per size/colour with the
   existing ledger, (b) resolves shipping from a shipping-rate table (Malta domestic, EU zone, UK, rest of
   world, CBM/weight-based), (c) resolves VAT by ship-to country with EU reverse-charge rules for B2B, (d)
   creates the order in `PENDING_PAYMENT`, and (e) only moves to `PAID` on a verified Stripe (or explicit
   manual bank transfer) event. On any failure the reservation is released by a compensating ledger event.
3. **Payments:** wire Stripe Payment Intents and the existing webhook route. Manual bank transfer (SEPA) is a
   first-class path for B2B: record the incoming payment, match it to the invoice, and mark paid only after
   reconciliation. Never simulate success.
4. **Storefront UX:** product page with the size-run matrix, real-time available-to-promise per size,
   back-in-stock capture, and a cart drawer. Keep the existing accessibility bar (axe-core WCAG 2.2 AA, 360px
   mobile) as a merge gate.
5. **Shipping and fulfilment:** carrier adapter interface (`CarrierAdapter`) with a sandbox adapter that
   produces deterministic labels and tracking, and real adapters behind env keys for DHL Express and one EU
   road carrier. The pack-ship gate must require a label before `SHIPPED`.
6. **Emails:** transactional outbox (order confirmation, shipping confirmation, return received, credit note
   issued) written to the DB and drained by a worker; Resend when configured, a visible outbox in `/support`
   when not.

**Gate:** an E2E test that buys a size, pays in Stripe test mode, ships, returns, and credits, with axe-core
clean at each step.

### MILESTONE 3: The moat engines become real, not reference

1. **Landed cost, live:** expose a landed-cost calculator that pulls HS/TARIC duty rates and EUR.1 preference
   eligibility from an editable rate table seeded with Malta-relevant chapters, applies FX from a daily rate
   source, and writes the result to the shipment record. Every quote must show the full waterfall:
   FOB, freight, insurance, THC, duty, haulage, landed unit cost, and margin at target and floor.
2. **Customs gate, live:** the container clearance gate (`422 ST-2001`) must check documents against a real
   checklist per origin (EUR.1, commercial invoice, packing list, bill of lading, certificate of origin, health
   or conformity certs where applicable) and store the verified document hash against the container.
3. **Forecast and replenishment:** fit the existing seasonal model per SKU/size curve, show the backtest error
   (MAPE) and the confidence band, and write the recommended PO with MOQ and carton-pack snapping. The forecast
   must be reproducible from a script (`npm run simulate:kpis` or a new `npm run forecast:backtest`).
4. **B2B credit:** AR aging buckets drive a real credit hold. The hold blocks new orders for that retailer and
   the override is admin-only and audited. Add a payment-reconciliation screen that clears holds.
5. **WMS:** wave picking with a real pick-scan API that verifies bin, SKU, size, and quantity; ABC slotting
   recalculated nightly; a pack station that prints a 4x6 label and records SSCC-18.
6. **Returns:** RMA grading routes to restock, refurbish (outlet price), supplier defect chargeback, or
   write-off, and posts the matching ledger event. The credit note PDF must match the posted ledger.
7. **Publish engine-level tests** (property-based with `fast-check`) for the invariants: on-hand conservation,
   never-negative available, idempotent replay, money rounding to 4 decimals, UTC-only timestamps.

**Gate:** every engine has at least one property test and one golden-file test.

### MILESTONE 4: The usability layer that makes people stay

1. **One-screen order desk:** the `/orders/[id]` page shows status, payment, stock reservation, pack-ship gate,
   invoice, and returns in one column flow with the next action as a single primary button. Kill every dead-end
   state: every empty state has a next action and a link to the relevant settings page.
2. **Keyboard-first keyboard map:** `?` opens the shortcut sheet, `g o` orders, `g i` inventory, `g w` wms,
   `/` search, `n` new, `u` undo. Persist the sheet state and document it on `/accessibility`.
3. **Onboarding:** a first-run checklist on the overview (import catalogue, set price lists, add a supplier,
   configure shipping, invite a teammate) that disappears when complete and is resumable.
4. **Mobile picker app:** a 360px-first pick and pack flow that works offline for one wave and syncs on
   reconnect, with a visible conflict resolution screen when a bin was changed elsewhere.
5. **Error and empty states:** every `ST-xxxx` problem code must map to a plain-English message and a suggested
   next action. Ship a `problemCopy` map and test that every code in `src/lib/domain/errors.ts` has copy.
6. **Accessibility:** keep WCAG 2.2 AA, add a manual screen-reader checklist to `docs/` and run the axe suite on
   every new route.
7. **Performance budget:** first load under 1.5s on the storefront and under 2.5s on the admin at 4G. Enforce
   with the existing `docs/PERFORMANCE_BUDGET.md` and a CI check on the bundle size.

**Gate:** a recorded 90-second walkthrough that shows the five jobs (import, quote, pick/pack/ship, return,
credit) with no dead ends, and a passing axe run on every route.

### MILESTONE 5: The ecosystem and the business model

1. **Extend the API surface** to a real public API: versioned, rate-limited, documented in `/api/v1/openapi.json`,
   with API keys per tenant, webhook subscriptions (order created, order paid, shipment dispatched, stock low,
   return graded) signed with HMAC-SHA256, and a retry outbox with exponential backoff.
2. **Integrations directory** (`/integrations`): each integration shows status (CONFIGURED / NOT CONFIGURED),
   what it does, and the exact env keys it needs. Build two real connectors end to end: an accounting export
   (CSV and X12 810) and a carrier label adapter. Stub the rest honestly.
3. **Multi-tenant:** every table carries `tenantId`; all queries are scoped; RLS policies on Postgres enforce it
   as a second line of defense. Seed a second synthetic tenant ("Sliema Pro Sports") to prove isolation in
   tests.
4. **Billing:** wire the three existing tiers (Sandbox, SMB Trade Desk, Multi-Shop and WMS) to Stripe
   subscriptions with entitlements (number of shops, users, WMS access, API rate limit, audit retention) enforced
   server-side. The pricing page must read its feature list from the entitlement map so the page and the product
   can never disagree.
5. **Analytics:** a real operator dashboard with gross margin after landed cost, stock cover by size, OTIF by
   supplier, AR aging, and returns rate by reason, all computed from the ledger, with a date-range filter and
   CSV export. No hardcoded numbers.
6. **Security review and threat model update:** extend `docs/THREAT_MODEL.md` (STRIDE) for multi-tenancy, API
   keys, webhooks, and payments. Add `npm audit` and dependency review to CI.

**Gate:** two-tenant isolation test passes; billing entitlements test passes; OpenAPI validates against the
routes; the security review documents every finding as fixed or explicitly accepted.

### MILESTONE 6: Proof (only claim what you can show)

1. Update `README.md` to the new architecture, and add an honest "what is production-ready" table with three
   columns: Shipped, Sandbox only, Not built.
2. Update `SAAS_CERTIFICATION.md`, `REDTEAM_AUDIT_REPORT.md`, and `CREDIBILITY_REPORT.md` from the real
   scripts, never by hand.
3. Add a `docs/BENCHMARKS.md` that only contains numbers reproduced by a `npm run benchmark` script.
4. Keep the synthetic-data disclosure on every public page that shows numbers.

## DEFINITION OF DONE (every milestone)

- `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, and `npm run test:e2e` pass.
- `npm run check:credibility`, `npm run grade:redteam`, and `npm run grade:saas` pass with honest output.
- No em or en dashes anywhere; no fabricated metrics; no simulated payment success.
- Every new route has a problem+json error contract, an idempotency requirement, and a test.
- Every UI change holds WCAG 2.2 AA on desktop and 360px mobile.
- The change is a small, reviewable commit with a one-line why.

## WHAT NOT TO DO

- Do not chase Shopify feature parity in themes, apps, or checkout UX for its own sake.
- Do not add a dependency that duplicates an existing engine without a written ADR.
- Do not weaken the honesty gates to make a number look better.
- Do not touch files outside the milestone scope; prefer targeted edits over rewrites.

## START HERE

Run the current gates first so you know the baseline:

```bash
npm run typecheck && npm run lint && npm test && npm run build
npm run check:credibility && npm run grade:redteam && npm run grade:saas
```

Then begin Milestone 0 and do not move on until its gate is green.
