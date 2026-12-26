# Test-Driven Development (TDD) & Quality Verification Strategy

SportsTrade OS follows a strict **Red -> Green -> Refactor** workflow backed by four automated verification layers and enforced V8 code coverage thresholds.

## The Four Verification Layers

| Layer | Location | Command | Purpose |
| :--- | :--- | :--- | :--- |
| Unit & Property | `tests/unit/` | `npm run test:unit` | Pure domain invariants, `fast-check` property tests, golden outputs, error-catalog parity |
| API Contract (HTTP) | `tests/api/` | `npm run test:api` | Real `NextRequest -> Route Handler` tests for auth, RBAC, `Idempotency-Key`, rate limiting, payload caps, Zod errors, and order state gates |
| Integration (DB) | `tests/integration/` | `npm run test:integration` | Ephemeral PostgreSQL 17 migration + `ST-1009` append-only trigger verification |
| End-to-End (Browser) | `tests/e2e/` | `npm run test:e2e` | Playwright Chromium desktop & 360px mobile workflows + `axe-core` WCAG 2.2 AA scans |

## Watch Mode & Coverage Gate

```bash
# Red-Green-Refactor interactive watch loop
npm run test:tdd

# Enforced V8 coverage gate (statements >= 75%, lines >= 75%, functions >= 75%, branches >= 60%)
npm run test:coverage
```

## Real Defects Caught by TDD
1. `POST /api/v1/auth/session` caught `TradeProblemError` (`503 ST-5002`) and misreported it as `422 ST-4002` when `SPORTSTRADE_SESSION_SECRET` was missing in production.
2. `POST /api/v1/state/reset` defaulted anonymous callers to `"admin"` and leaked unredacted landed cost/margin snapshots.
3. `src/lib/api/http.ts` was not enforcing `Idempotency-Key` (`400 ST-1006`), replay caching, `409 ST-1007` digest mismatch, or mapping `ZodError` to `422 ST-4002`.
4. `transitionOmnichannelOrder` mutated `order.status` to `"SHIPPED"` before checking the `ST-3004` carrier label gate.
5. `POST /api/v1/orders/transition` overwrote `404 ST-4004` and `422 ST-3004` with hardcoded `409 ST-4009`.
6. `src/app/api/v1/openapi.json` was missing `/cart`, `/checkout`, `/outbox`, and `/analytics`.
