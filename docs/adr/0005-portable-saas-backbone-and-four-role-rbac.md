# ADR-0005: Portable SaaS Backbone and Four-Role RBAC

- **Status:** Accepted
- **Context:** Production trade software requires secure auth, rate limiting, billing HMAC verification, and role-based access control.
- **Decision:** Integrate `@saas/backbone` for auth/billing/RLS/GDPR plus explicit `admin`, `buyer`, `retailer`, and `warehouse` RBAC gates.
- **Consequences:** Certified at `100.0 / 100` (`S-TIER SAAS CERTIFIED`) via `npm run grade:saas`.
