import { beforeEach, describe, expect, it } from "vitest";
import { GET as sessionGet, POST as sessionPost, DELETE as sessionDelete } from "@/app/api/v1/auth/session/route";
import { POST as recordsPost } from "@/app/api/v1/records/route";
import { POST as flagsPost } from "@/app/api/v1/flags/route";
import { POST as restorePost } from "@/app/api/v1/state/restore/route";
import { POST as resetPost } from "@/app/api/v1/state/reset/route";
import { POST as returnsGradePost } from "@/app/api/v1/returns/grade/route";
import { POST as stripeWebhookPost } from "@/app/api/saas/webhook/route";
import { POST as checkoutPost } from "@/app/api/v1/checkout/route";
import { buildPublicSnapshot, getTradeState } from "@/lib/store/tradeStore";
import { apiReq, expectProblem, resetTestWorld } from "../helpers/tddHarness";

describe("TDD Cycle 1: Security, Auth, Idempotency, Rate Limit & Error Catalog", () => {
  beforeEach(() => {
    resetTestWorld();
  });

  it("1. fails closed with 503 ST-5002 when NODE_ENV=production and session secret is unset", async () => {
    const prevEnv = process.env.NODE_ENV;
    const prevSecret = process.env.SPORTSTRADE_SESSION_SECRET;
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    delete process.env.SPORTSTRADE_SESSION_SECRET;
    try {
      const res = await sessionPost(
        apiReq("/api/v1/auth/session", {
          method: "POST",
          anonymous: true,
          body: { action: "switch_demo_role", role: "admin" },
        }),
      );
      await expectProblem(res, 503, "ST-5002");
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV = prevEnv;
      process.env.SPORTSTRADE_SESSION_SECRET = prevSecret;
    }
  });

  it("2. enforces full auth lifecycle and prevents registered retailer role escalation", async () => {
    const regRes = await sessionPost(
      apiReq("/api/v1/auth/session", {
        method: "POST",
        anonymous: true,
        body: {
          action: "register",
          displayName: "Sliema Buyer",
          email: "buyer@tdd.example",
          organization: "Sliema Pro Sports",
          role: "retailer",
          password: "StrongPassword123!",
        },
      }),
    );
    expect(regRes.status).toBe(201);
    const cookieHeader = regRes.headers.get("set-cookie") ?? "";
    expect(cookieHeader).toContain("sportstrade_session=");

    // Duplicate email -> 409 ST-4008
    const dupRes = await sessionPost(
      apiReq("/api/v1/auth/session", {
        method: "POST",
        anonymous: true,
        body: {
          action: "register",
          displayName: "Dup",
          email: "buyer@tdd.example",
          organization: "Sliema Pro Sports",
          role: "retailer",
          password: "StrongPassword123!",
        },
      }),
    );
    await expectProblem(dupRes, 409, "ST-4008");

    // Invalid password -> 401 ST-1013
    const badLogin = await sessionPost(
      apiReq("/api/v1/auth/session", {
        method: "POST",
        anonymous: true,
        body: { action: "login", email: "buyer@tdd.example", password: "wrong" },
      }),
    );
    await expectProblem(badLogin, 401, "ST-1013");

    // Valid login -> 200
    const goodLogin = await sessionPost(
      apiReq("/api/v1/auth/session", {
        method: "POST",
        anonymous: true,
        body: { action: "login", email: "buyer@tdd.example", password: "StrongPassword123!" },
      }),
    );
    expect(goodLogin.status).toBe(200);
    const authCookie = (goodLogin.headers.get("set-cookie") ?? "").split(";")[0];

    // GET session confirms authenticated
    const meRes = await sessionGet(
      apiReq("/api/v1/auth/session", { method: "GET", anonymous: true, headers: { cookie: authCookie } }),
    );
    const meJson = (await meRes.json()) as { authenticated: boolean; session?: { role: string } };
    expect(meJson.authenticated).toBe(true);
    expect(meJson.session?.role).toBe("retailer");

    // DELETE session clears cookie
    const outRes = await sessionDelete();
    expect(outRes.headers.get("set-cookie") ?? "").toContain("Max-Age=0");

    // Registered retailer sending x-trade-role: admin must be rejected with 403 ST-1013
    const recRes = await recordsPost(
      apiReq("/api/v1/records", {
        method: "POST",
        role: "retailer",
        authMode: "registered_account",
        headers: { "x-trade-role": "admin" },
        body: {
          entity: "inventory",
          data: { sku: "ESC-1", title: "Escalate", size: "EU 42", color: "Navy", onHand: 5 },
        },
      }),
    );
    await expectProblem(recRes, 403, "ST-1013");

    const flagRes = await flagsPost(
      apiReq("/api/v1/flags", {
        method: "POST",
        role: "retailer",
        authMode: "registered_account",
        headers: { "x-trade-role": "admin" },
        body: { key: "strict_customs_gate", enabled: false },
      }),
    );
    await expectProblem(flagRes, 403, "ST-1013");

    const restoreRes = await restorePost(
      apiReq("/api/v1/state/restore", {
        method: "POST",
        role: "retailer",
        authMode: "registered_account",
        headers: { "x-trade-role": "admin" },
      }),
    );
    await expectProblem(restoreRes, 403, "ST-1013");
  });

  it("3. redacts snapshot on anonymous POST /api/v1/state/reset", async () => {
    const res = await resetPost(
      apiReq("/api/v1/state/reset", { method: "POST", anonymous: true }),
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as { snapshot: { inventory: Array<{ unitLandedCostEur: string }> } };
    expect(json.snapshot.inventory[0]?.unitLandedCostEur).toBe("REDACTED");
  });

  it("4. enforces HTTP Idempotency-Key (ST-1006), replay caching, and conflict (ST-1007)", async () => {
    const missingKeyRes = await flagsPost(
      apiReq("/api/v1/flags", {
        method: "POST",
        role: "admin",
        idempotencyKey: null,
        body: { key: "strict_customs_gate", enabled: true },
      }),
    );
    await expectProblem(missingKeyRes, 400, "ST-1006");

    const beforeOnHand = buildPublicSnapshot("admin").kpis.totalOnHand;
    const payload = {
      entity: "inventory",
      data: {
        sku: "TDD-IDEMP-01",
        title: "Idempotent Shoe",
        category: "Footwear",
        size: "EU 42",
        color: "Teal",
        warehouseBin: "HF-A09-01",
        abcZone: "A",
        msrpExVatEur: "120.00",
        onHand: 10,
      },
    };

    const firstRes = await recordsPost(
      apiReq("/api/v1/records", {
        method: "POST",
        role: "admin",
        idempotencyKey: "idem-rec-1",
        body: payload,
      }),
    );
    expect(firstRes.status).toBe(200);
    expect(buildPublicSnapshot("admin").kpis.totalOnHand).toBe(beforeOnHand + 10);

    // Exact replay returns cached 200 with X-Idempotency-Replayed header and zero stock drift
    const replayRes = await recordsPost(
      apiReq("/api/v1/records", {
        method: "POST",
        role: "admin",
        idempotencyKey: "idem-rec-1",
        body: payload,
      }),
    );
    expect(replayRes.status).toBe(200);
    expect(replayRes.headers.get("x-idempotency-replayed")).toBe("true");
    expect(buildPublicSnapshot("admin").kpis.totalOnHand).toBe(beforeOnHand + 10);
    expect(getTradeState().metrics.idempotencyReplays).toBeGreaterThanOrEqual(1);

    // Different payload with same key -> 409 ST-1007
    const conflictRes = await recordsPost(
      apiReq("/api/v1/records", {
        method: "POST",
        role: "admin",
        idempotencyKey: "idem-rec-1",
        body: {
          entity: "inventory",
          data: { ...payload.data, onHand: 99 },
        },
      }),
    );
    await expectProblem(conflictRes, 409, "ST-1007");
    expect(getTradeState().metrics.idempotencyConflicts).toBeGreaterThanOrEqual(1);
  });

  it("5. maps Zod validation errors to 422 ST-4002 instead of 500 ST-5000", async () => {
    const res = await returnsGradePost(
      apiReq("/api/v1/returns/grade", {
        method: "POST",
        role: "admin",
        body: { rmaNumber: "RMA-2026-771", grade: "INVALID_GRADE", quantity: 1 },
      }),
    );
    await expectProblem(res, 422, "ST-4002");
  });

  it("6. enforces 64KB payload size cap (413 ST-4013) and write rate limit (429 ST-4029)", async () => {
    const bigRes = await flagsPost(
      apiReq("/api/v1/flags", {
        method: "POST",
        role: "admin",
        headers: { "content-length": "70000" },
        body: { key: "strict_customs_gate", enabled: true },
      }),
    );
    await expectProblem(bigRes, 413, "ST-4013");

    const prevMax = process.env.SPORTSTRADE_RATE_LIMIT_MAX;
    process.env.SPORTSTRADE_RATE_LIMIT_MAX = "2";
    const firstFlagKey = getTradeState().flags[0]?.key ?? "strict_customs_gate";
    try {
      const r1 = await flagsPost(
        apiReq("/api/v1/flags", {
          method: "POST",
          role: "admin",
          headers: { "x-forwarded-for": "10.0.0.99" },
          body: { key: firstFlagKey, enabled: true },
        }),
      );
      expect(r1.status).toBe(200);
      const r2 = await flagsPost(
        apiReq("/api/v1/flags", {
          method: "POST",
          role: "admin",
          headers: { "x-forwarded-for": "10.0.0.99" },
          body: { key: firstFlagKey, enabled: true },
        }),
      );
      expect(r2.status).toBe(200);
      const r3 = await flagsPost(
        apiReq("/api/v1/flags", {
          method: "POST",
          role: "admin",
          headers: { "x-forwarded-for": "10.0.0.99" },
          body: { key: firstFlagKey, enabled: true },
        }),
      );
      await expectProblem(r3, 429, "ST-4029");
    } finally {
      if (prevMax === undefined) delete process.env.SPORTSTRADE_RATE_LIMIT_MAX;
      else process.env.SPORTSTRADE_RATE_LIMIT_MAX = prevMax;
    }
  });

  it("7. fails closed with 503 ST-5003 on Stripe webhook and checkout when keys are unset", async () => {
    const prevWebhook = process.env.STRIPE_WEBHOOK_SECRET;
    const prevSecret = process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_WEBHOOK_SECRET;
    delete process.env.STRIPE_SECRET_KEY;
    try {
      const whRes = await stripeWebhookPost(
        apiReq("/api/saas/webhook", { method: "POST", anonymous: true, body: { type: "checkout.session.completed" } }),
      );
      await expectProblem(whRes, 503, "ST-5003");

      const chkRes = await checkoutPost(
        apiReq("/api/v1/checkout", {
          method: "POST",
          anonymous: true,
          body: { paymentMethod: "STRIPE", subtotalExVatEur: "100.00", destinationCountryIso: "MT" },
        }),
      );
      await expectProblem(chkRes, 503, "ST-5003");
    } finally {
      if (prevWebhook) process.env.STRIPE_WEBHOOK_SECRET = prevWebhook;
      if (prevSecret) process.env.STRIPE_SECRET_KEY = prevSecret;
    }
  });
});
