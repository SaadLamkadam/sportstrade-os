// Deterministic test secret for Vitest runs.
// Production-mode fail-closed tests temporarily delete this and restore it in finally blocks.
process.env.SPORTSTRADE_SESSION_SECRET ||= "tdd-vitest-hmac-secret-malta-2026-min32chars";
