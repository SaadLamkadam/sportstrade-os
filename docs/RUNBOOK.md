# Operational Runbooks

## RB-01: Audit Hash-Chain Verification Failure
- **Trigger:** `GET /api/v1/audit/verify` returns `valid: false` with non-null `brokenAtSeq`.
- **Action:** Freeze mutating trade endpoints, inspect the entry at `brokenAtSeq`, compare against immutable backup snapshots, and log a security incident.

## RB-02: Idempotency Conflict Storm (`409 ST-1007`)
- **Trigger:** Elevated `idempotencyConflicts` counter in `/api/v1/observability`.
- **Action:** Inspect client retry logic to confirm clients are not reusing keys across modified payloads.

## RB-03: Malta Freeport Customs Hold (`422 ST-2001`)
- **Trigger:** Container blocked at MTMAR clearance gate.
- **Action:** Request missing `EUR.1`, `SAD`, or `TARIC` verification from the supplier broker; verify checksum and re-submit clearance.

## RB-04: B2B Credit Hold & Margin Override Triage (`422 ST-2002 / ST-2003`)
- **Trigger:** Retailer quote blocked by `60d+` overdue AR or pocket margin below floor.
- **Action:** Finance reconciles aged AR; only `admin` role may sign an audited override with business justification.

## RB-05: B2C Size-Sweep Fraud Spike (`BLOCK_HOLD`)
- **Trigger:** Spike in `fraudBlocks` counter in `/api/v1/observability`.
- **Action:** Review `SIZE_SWEEP_RESALE_PATTERN` and `BIN_SHIP_MISMATCH` reasons; keep `b2c_size_sweep_fraud_shield` flag enabled.
