# SportsTrade OS - Automated Invariant Verification Report

> Generated deterministically by `npm run grade:redteam` on 2026-12-26T07:31:52.566Z.

## Verification Scope Summary (18/18 Automated Probes PASS)

| Scope | Status | Basis |
| :--- | :---: | :--- |
| Domain & Validation Invariants | 12/12 PASS | Automated runtime invariant probes executed on live server state. |
| OSS Protocol Adapters | 6/6 PASS | In-process barcode SVG, PDF, CSV, X12 EDI, HMAC, and Fuse.js checks. |
| Human Usability & Screen Reader | NOT MEASURED | No human SUS participant study or manual NVDA/VoiceOver audit conducted. |
| Production DB, Payments & Carriers | DEMO SANDBOX | Synthetic in-memory store active. Live credentials required in /integrations. |

## Domain & Validation Probes (12/12 PASS)

| ID | Check | Status | Evidence |
| :--- | :--- | :---: | :--- |
| P0_OVERSTOCK_9999 | Reject overstock 9999 order | PASS | ST-1002 INSUFFICIENT_AVAILABLE_STOCK: Requested 9999 for "quantity" exceeds available stock (138). |
| P0_NEGATIVE_FRACTIONAL | Reject -999, negative, zero, fractional, NaN qty | PASS | All 5 invalid inputs threw ST-1001. |
| P0_LANDED_COST_CONSERVATION | Landed cost sums FOB+Freight+Ins+THC+Duty+Haulage | PASS | Total EUR 40816.32; exact EUR 0.00 remainder=true. |
| P0_FOUR_BUCKET_MATH | 4-bucket math (OnHand - Reserved - Allocated = Available) | PASS | 17/17 variants reconciled; allocated visible=true. |
| P0_RBAC_ENFORCEMENT | RBAC blocks retailer inventory/approve/WMS writes | PASS | Retailer restricted to read/quote/checkout/RMA-request. |
| P0_PICK_PACK_SHIP_GATE | Block shipping without pick and pack | PASS | CONFIRMED/PICKING -> SHIP rejected; all shipped orders packed. |
| P0_ORDER_LINKED_RMA | Order-linked RMA with qty caps | PASS | 3/3 RMAs linked to valid shipped orders. |
| P0_ORDER_DETAIL_COMPLETE | Complete order detail, tax code & payment state | PASS | 6/6 orders complete. |
| P0_SEARCH_INDEX_COVERAGE | Cross-entity Fuse.js fuzzy search coverage | PASS | 7/7 entity buckets indexed; Fuse hits=2. |
| P0_B2B_WATERFALL_PARITY | B2B waterfall parity across /b2b and storefront | PASS | Waterfall EUR 79.58 vs Storefront EUR 79.58. |
| P0_CATALOG_AND_LOCATIONS_DEPTH | Catalog, multi-location, PO, CRM & RMA depth | PASS | 17 SKUs, 3 locations, 3 POs, 6 customers, 3 RMAs. |
| P0_AUDIT_HASH_CHAIN_VALID | Cryptographic SHA-256 audit chain intact | PASS | 6 chained events verified. |

## OSS Protocol Probes

| ID | Check | Status | Evidence |
| :--- | :--- | :---: | :--- |
| OSS_BWIP_BARCODES | bwip-js EAN-13, GS1-128 & QR SVG generation | PASS | Valid SVG generated for EAN-13, GS1-128, QR. |
| OSS_JSPDF_INVOICE | jsPDF real PDF invoice generation (%PDF-) | PASS | Generated 6233 bytes. |
| OSS_PAPAPARSE_CSV | PapaParse bulk CSV import + Zod validation | PASS | Accepted 1 valid, rejected 1 invalid. |
| OSS_NODE_X12_EDI | node-x12 ANSI EDI 850/856 round-trip | PASS | Parsed ST*850 (4 segs) & ST*856. |
| OSS_HMAC_WEBHOOK | HMAC-SHA256 signed webhook verification | PASS | Valid HMAC accepted; tampered payload rejected. |
| OSS_FUSE_SEARCH | Fuse.js weighted 7-entity fuzzy search | PASS | 7/7 buckets indexed. |

## Unmeasured & Out-of-Scope Disclosure

| Item | Status | Note |
| :--- | :---: | :--- |
| System Usability Scale (Human SUS) | NOT MEASURED | Requires moderated testing with real external users. |
| Manual Screen-Reader Audit (NVDA / VoiceOver / JAWS) | NOT MEASURED | Only automated axe-core DOM checks run in CI. |
| Live Postgres / Stripe / Carrier APIs | NOT CONFIGURED | Running in sandbox fallback until production env keys are supplied. |
| Physical RF Scanners / ASRS Hardware | OUT OF SCOPE | Software layer generates GS1-128 SVG barcodes only. |
