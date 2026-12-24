# ADR-006: Open-Source Enterprise Stack Selection (MIT / Apache-2.0 / ISC)

- Status: Accepted
- Date: 2026-12-24

## Context

To upgrade SportsTrade OS into a multi-domain SME enterprise framework (multi-channel shop creation, live storefront checkout, omnichannel order lifecycle, scenario simulation engine, and usability telemetry lab) without reinventing foundational wheels or introducing license/hosting risk on Vercel Hobby, we evaluated leading GitHub open-source projects.

## Decisions

1. **Adopted directly (permissive licenses, pure JS/TS, serverless-native):**
   - `@tanstack/react-table` (`MIT`): headless sorting, selection, pagination, and filtering inside Bootstrap 5.3 tables.
   - `nuqs` (`MIT`): type-safe URL query-string state for shareable and refresh-safe filters.
   - `cmdk` (`MIT`): global `Cmd+K` command palette for 2-keystroke navigation across shops, orders, and actions.
   - `zustand` + `zundo` (`MIT`): temporal undo/redo client tracker paired with server-side snapshot checkpoints.
   - `xstate` + `@xstate/graph` (`MIT`): formal statechart for the omnichannel order lifecycle and shortest-path verification.
   - `json-rules-engine` (`ISC`): declarative JSON policy engine powering shop pricing, credit holds, fraud blocks, and margin floors.
   - `fast-check` (`MIT`, devDependency): seeded property-based testing across randomized scenario shocks.
   - `web-vitals` (`Apache-2.0`): live browser INP, LCP, and CLS telemetry inside the Usability Lab.

2. **Reference blueprints adapted:**
   - `vercel/platforms` multi-tenant storefront studio pattern (`/shops` + `/store/[slug]`).
   - `medusajs/b2b-starter-medusa` (`MIT`) bulk size-run matrix cart and RFQ patterns.
   - `marmelab/react-admin` (`MIT`) & `refinedev/refine` (`MIT`) bulk-selection and undo patterns.

3. **Rejected monoliths (license and serverless mismatch):**
   - `medusajs/medusa` core, `vendurehq/vendure`, `evershopcommerce/evershop` (`GPL-3.0`), `ToolJet/ToolJet` (`AGPL-3.0`), and `frappe/erpnext` (`GPL-3.0`) require separate always-on servers/workers and carry copyleft or BSL license obligations incompatible with this MIT reference repository.
   - `gorules/zen` uses native Rust N-API binaries that add cross-platform bundling fragility on Vercel serverless functions compared to pure-TS `json-rules-engine`.

## Consequences

- Zero copyleft or proprietary lock-in; full compatibility with `MIT` distribution.
- Zero external daemon requirements; entire framework deploys cleanly as a single Vercel Hobby Next.js application.
