import { describe, expect, it } from "vitest";
import { MemoryStore } from "@/lib/store/store";
import { assertTenantEntitlement, PLAN_ENTITLEMENTS } from "@/lib/billing/entitlements";
import { GET as analyticsGet } from "@/app/api/v1/analytics/route";
import { NextRequest } from "next/server";

describe("Milestone 5: Multi-Tenant Isolation, Entitlements & Ledger Analytics", () => {
  it("isolates persisted idempotency and audit records strictly between two tenants", async () => {
    const store = new MemoryStore();
    await store.saveIdempotencyRecord({
      tenantId: "valletta-imports",
      key: "iso-key-1",
      method: "POST",
      path: "/api/v1/checkout",
      requestHash: "abc",
      statusCode: 201,
      responseBody: { tenant: "valletta" },
      expiresAtUtc: new Date(Date.now() + 60_000).toISOString(),
    });

    const a = await store.getIdempotencyRecord("valletta-imports", "iso-key-1");
    const b = await store.getIdempotencyRecord("sliema-pro-sports", "iso-key-1");
    expect(a).not.toBeNull();
    expect(b).toBeNull();
  });

  it("enforces PLAN_ENTITLEMENTS limits server-side", () => {
    expect(PLAN_ENTITLEMENTS.SANDBOX.wmsEnabled).toBe(false);
    expect(() => assertTenantEntitlement("SANDBOX", "wms")).toThrow(/ST-1013/);
    expect(() => assertTenantEntitlement("SANDBOX", "create_shop", 1)).toThrow(/ST-1013/);
    expect(() => assertTenantEntitlement("MULTI_SHOP_WMS", "wms")).not.toThrow();
  });

  it("computes analytics dynamically from live state and exports CSV", async () => {
    const res = await analyticsGet(new NextRequest("http://localhost:3000/api/v1/analytics"));
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      ok: boolean;
      dataLabel: string;
      metrics: { totalOnHandUnits: number; blendedGrossMarginPct: number };
    };
    expect(json.ok).toBe(true);
    expect(json.dataLabel).toBe("SYNTHETIC_LEDGER_COMPUTED");
    expect(json.metrics.totalOnHandUnits).toBeGreaterThan(0);

    const csvRes = await analyticsGet(new NextRequest("http://localhost:3000/api/v1/analytics?format=csv"));
    expect(csvRes.status).toBe(200);
    const csv = await csvRes.text();
    expect(csv).toContain("sku,size,color,onHand,available,unitCostEur,msrpExVatEur");
  });
});
