# SportsTrade OS

Synthetic Malta-EU sports import/export, B2B wholesale, B2C storefront, and Hal Far WMS reference platform built with Next.js 16, TypeScript, Tailwind CSS, Prisma/PostgreSQL, and `@saas/backbone`.

> **Synthetic Data Scope:** All companies (`Valletta Athletic Imports Ltd [SYNTHETIC]`), EORI codes (`MT99204100SYNTH`), container IDs, SKUs, retail accounts, and before/after benchmark KPIs are strictly synthetic. Zero real customer or company PII is stored or transmitted.

## Live Portfolio Artifacts
- **Live Demo:** `https://sportstrade-os.vercel.app`
- **90-Second Demo Video:** `public/demo/sportstrade-os-90s-demo.mp4` (storyboard in [docs/VIDEO_WALKTHROUGH.md](docs/VIDEO_WALKTHROUGH.md))
- **OpenAPI 3.1 Spec:** `/api/v1/openapi.json`
- **SaaS Backbone Certification:** `100.0 / 100 -- S-TIER SAAS CERTIFIED` ([SAAS_CERTIFICATION.md](SAAS_CERTIFICATION.md))
- **Repository Credibility Audit:** [CREDIBILITY_REPORT.md](CREDIBILITY_REPORT.md)

## Problem -> Solution
Mid-market EU sports importers routinely lose margin across disconnected spreadsheets for FOB-to-landed cost calculations, size/color stockoversells, unverified customs paperwork, overdue B2B credit exposure, and inefficient warehouse pick paths. **SportsTrade OS** unifies these workflows into a single event-sourced, role-governed platform with fixed-point decimal money (`DECIMAL(19,4)`), explicit UTC timestamps, idempotent mutations (`Idempotency-Key` + SHA-256 payload digest), and an immutable SHA-256 hash-chained audit trail.

## Quickstart
```bash
npm install
npm run dev
```

## Verification & Quality Gates
```bash
npm run typecheck
npm test
npm run build
npm run grade:saas
npm run check:credibility
npm run simulate:kpis
npm run test:e2e
```

## Domain Capabilities (12 Integrated Engines)
1. **Event-Sourced Inventory Ledger** (`src/lib/domain/inventoryLedger.ts`) with size/color reservation & allocation invariants.
2. **Landed Cost Engine** (`src/lib/domain/landedCost.ts`) with HS TARIC duty, EU-Vietnam EUR.1 FTA preference, 18% Malta Import VAT, CBM-weighted freight/THC, and FX stress scenarios.
3. **Supplier Scorecard** (`src/lib/domain/supplierScorecard.ts`) weighting OTIF %, lead-time variance, AQL defect rate, and compliance accuracy.
4. **Container ETA Risk & Customs Document Checklist Gate** (`src/lib/domain/containerCustoms.ts`) blocking release (`422 ST-2001`) if mandatory EU/Malta documents are unverified.
5. **B2B Credit Risk Exposure** (`src/lib/domain/b2bCreditPricing.ts`) with AR ageing buckets and automatic `60d+` overdue holds (`422 ST-2002`).
6. **Price Waterfall & Margin Guardrail Approval** enforcing target (`28%`) and hard floor (`18%`) margins with `admin`-only audited overrides (`403 ST-1013` for unauthorized roles).
7. **Demand Forecast (Seasonal + EU Size Curve)** (`src/lib/domain/forecastReplenishment.ts`) modelling Malta seasonality across footwear, padel, triathlon, and football.
8. **Replenishment Optimizer** computing exact safety stock, reorder point, MOQ, carton pack multiple snapping, and 40ft HC container fill %.
9. **WMS Wave Picking & ABC Slotting** (`src/lib/domain/wmsReturns.ts`) with serpentine S-curve pick path generation and Pareto COI slotting.
10. **Returns Grading & Refurbishment (RMA)** routing returns into Grade A restock, Grade B refurbish (`-25%` outlet), Grade C supplier defect chargeback, or Grade D recycling write-off.
11. **B2C Fraud & Chargeback Shield** (`src/lib/domain/b2cFraud.ts`) scoring IP/BIN mismatches, velocity, freight forwarders, and multi-size footwear sweeps.
12. **Immutable Audit Chain, Observability & Feature Flags** (`src/lib/domain/auditObservabilityFlags.ts`) with SHA-256 hash chaining, W3C trace spans, and live role-targeted flags.

## Production Readiness Matrix (Honest Status)
| Capability | Shipped | Sandbox only | Not built |
| :--- | :--- | :--- | :--- |
| Inventory Ledger & Audit Chain | Append-only event ledger, SHA-256 hash chain, PostgreSQL 17 `ST-1009` triggers | In-memory `MOCK_MODE` when `DATABASE_URL` is unset | Automated multi-region ledger replication |
| Auth, RBAC & Session Security | Fail-closed `SPORTSTRADE_SESSION_SECRET`, signed session cookies, `resolveWriteRole` across writes | Demo persona switcher on `/login` & `/account` | Enterprise SAML / SCIM SSO |
| Storefront, Cart & Checkout | Server-side cart pricing/merge, EU VAT reverse-charge resolver, `ST-3004` label-before-ship gate | SEPA manual bank transfer & sandbox carrier labels | Live Stripe charges (`503 ST-5003` until keys configured) |
| Landed Cost, Customs & Forecast | TARIC/EUR.1 rate table, SHA-256 customs doc gate, reproducible `npm run forecast:backtest` MAPE | Synthetic reference rates & FX values | Live Malta ASYCUDA / SAD broker filing |
| Ecosystem & Analytics | Multi-tenant isolation, `PLAN_ENTITLEMENTS` single source, ledger-computed `/analytics` + CSV | Local transactional email outbox on `/support` | Live Resend / DHL Express API delivery |
| Accessibility & Usability | Playwright + axe-core WCAG 2.2 AA CI checks, `?`/`g o`/`g i`/`g w`/`/`/`n`/`u` shortcuts, `problemCopy` | Automated telemetry in `/usability-lab` | Human SUS study & manual VoiceOver/NVDA sign-off |

## Synthetic Before / After Benchmark KPIs
Reproduced deterministically by `npm run simulate:kpis`. See [docs/CASE_STUDIES.md](docs/CASE_STUDIES.md).

## Engineering Documentation
- **C4 Architecture:** [docs/architecture/C4.md](docs/architecture/C4.md)
- **Threat Model (STRIDE):** [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md)
- **Operational Runbooks:** [docs/RUNBOOK.md](docs/RUNBOOK.md)
- **Performance Budget:** [docs/PERFORMANCE_BUDGET.md](docs/PERFORMANCE_BUDGET.md)
- **ADRs:** [0001](docs/adr/0001-event-sourced-inventory-ledger-and-size-color-reservations.md), [0002](docs/adr/0002-fixed-point-decimal-money-and-utc-invariants.md), [0003](docs/adr/0003-malta-eu-landed-cost-taric-and-customs-gate.md), [0004](docs/adr/0004-b2b-price-waterfall-margin-guardrail-and-credit-exposure.md), [0005](docs/adr/0005-portable-saas-backbone-and-four-role-rbac.md)
- **Governance:** [LICENSE](LICENSE) | [SECURITY.md](SECURITY.md) | [CONTRIBUTING.md](CONTRIBUTING.md) | [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) | [CHANGELOG.md](CHANGELOG.md)
