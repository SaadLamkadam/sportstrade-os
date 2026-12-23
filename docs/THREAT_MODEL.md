# STRIDE Threat Model: SportsTrade OS

| Threat | Surface | Mitigation |
| :--- | :--- | :--- |
| **Spoofing** | Replayed or forged API mutations | Required `Idempotency-Key` with SHA-256 canonical payload hash (`409 ST-1007` on mismatch); HMAC-SHA256 webhook verification in `@saas/backbone/billing`. |
| **Tampering** | Ledger stock or historical audit log modification | Append-only event sourcing; PostgreSQL triggers blocking `UPDATE`/`DELETE` (`ST-1009`); SHA-256 hash-chained audit trail verified via `/api/v1/audit/verify`. |
| **Repudiation** | Disputed margin override or customs release | Every mutation records `actorRole`, UTC timestamp (`ST-1008`), `X-Correlation-Id`, `X-Trace-Id`, and reason string. |
| **Information Disclosure** | PII leaks or secret exposure | Strictly synthetic seed data (`[SYNTHETIC]`), `.env` gitignored, Supabase 2026 RLS policies (`(select auth.uid()) = user_id`), zero credentials committed. |
| **Denial of Service** | Brute-force auth or malformed numeric payloads | `SlidingWindowShield` rate limiter in `@saas/backbone/shield`; Zod schema bounds and strict `BigInt` decimal parsing. |
| **Elevation of Privilege** | Retailer approving own margin override or toggling flags | Server-side RBAC gate (`assertRolePermission`) returning `403 ST-1013` for unauthorized roles. |
