import { beforeEach, describe, expect, it } from "vitest";
import { GET as stateGet } from "@/app/api/v1/state/route";
import { POST as recordsPost, PATCH as recordsPatch, DELETE as recordsDelete } from "@/app/api/v1/records/route";
import { POST as restorePost } from "@/app/api/v1/state/restore/route";
import { POST as transitionPost } from "@/app/api/v1/orders/transition/route";
import { POST as labelPost, GET as labelGet } from "@/app/api/v1/orders/[id]/label/route";
import { GET as invoicePdfGet } from "@/app/api/v1/orders/[id]/invoice.pdf/route";
import { GET as barcodesGet } from "@/app/api/v1/barcodes/route";
import { GET as observabilityGet } from "@/app/api/v1/observability/route";
import { GET as auditVerifyGet } from "@/app/api/v1/audit/verify/route";
import { GET as openApiGet } from "@/app/api/v1/openapi.json/route";
import { POST as integrationsTestPost } from "@/app/api/v1/integrations/test/route";
import { POST as scenarioRunPost } from "@/app/api/v1/scenarios/run/route";
import { GET as usabilityGet } from "@/app/api/v1/usability/evaluate/route";
import { getTradeState } from "@/lib/store/tradeStore";
import { apiReq, assertAuditChainValid, expectProblem, resetTestWorld } from "../helpers/tddHarness";

describe("TDD Cycle 2: End-to-End API Domain Workflows & Contracts", () => {
  beforeEach(() => {
    resetTestWorld();
  });

  it("1. redacts GET /api/v1/state for retailer and exposes full costs for admin", async () => {
    const rRes = await stateGet(apiReq("/api/v1/state", { method: "GET", role: "retailer" }));
    expect(rRes.status).toBe(200);
    const rJson = (await rRes.json()) as { inventory: Array<{ unitLandedCostEur: string }> };
    expect(rJson.inventory[0]?.unitLandedCostEur).toBe("REDACTED");

    const aRes = await stateGet(apiReq("/api/v1/state", { method: "GET", role: "admin" }));
    expect(aRes.status).toBe(200);
    const aJson = (await aRes.json()) as { inventory: Array<{ unitLandedCostEur: string }> };
    expect(aJson.inventory[0]?.unitLandedCostEur).not.toBe("REDACTED");
  });

  it("2. runs inventory CRUD (POST/PATCH/DELETE) and restores via undo checkpoint", async () => {
    const createRes = await recordsPost(
      apiReq("/api/v1/records", {
        method: "POST",
        role: "admin",
        body: {
          entity: "inventory",
          data: {
            sku: "TDD-FLOW-99",
            title: "Flow Test Runner",
            category: "Footwear",
            size: "EU 43",
            color: "Navy",
            warehouseBin: "HF-A02-01",
            abcZone: "A",
            msrpExVatEur: "139.00",
            onHand: 15,
          },
        },
      }),
    );
    expect(createRes.status).toBe(200);

    const patchRes = await recordsPatch(
      apiReq("/api/v1/records", {
        method: "PATCH",
        role: "admin",
        body: {
          entity: "inventory",
          data: {
            sku: "TDD-FLOW-99",
            title: "Flow Test Runner v2",
            category: "Footwear",
            size: "EU 43",
            color: "Navy",
            warehouseBin: "HF-A02-01",
            abcZone: "A",
            msrpExVatEur: "149.00",
            onHandDelta: 5,
          },
        },
      }),
    );
    expect(patchRes.status).toBe(200);

    const delRes = await recordsDelete(
      apiReq("/api/v1/records", {
        method: "DELETE",
        role: "admin",
        body: { entity: "inventory", data: { sku: "TDD-FLOW-99", size: "EU 43", color: "Navy" } },
      }),
    );
    expect(delRes.status).toBe(200);

    const restoreRes = await restorePost(apiReq("/api/v1/state/restore", { method: "POST", role: "admin" }));
    expect(restoreRes.status).toBe(200);
    const restored = (await restoreRes.json()) as { ok: boolean; snapshot: unknown };
    expect(restored.snapshot).toBeDefined();
    assertAuditChainValid();
  });

  it("3. preserves exact ST-4004, ST-4009, and ST-3004 HTTP error codes on order transitions", async () => {
    const missingRes = await transitionPost(
      apiReq("/api/v1/orders/transition", {
        method: "POST",
        role: "admin",
        body: { orderId: "ORD-DOES-NOT-EXIST", event: "ASSIGN_WAVE" },
      }),
    );
    await expectProblem(missingRes, 404, "ST-4004");

    const skipRes = await transitionPost(
      apiReq("/api/v1/orders/transition", {
        method: "POST",
        role: "admin",
        body: { orderId: "OMN-2026-401", event: "SHIP_ORDER" },
      }),
    );
    await expectProblem(skipRes, 409, "ST-4009");

    // Progress OMN-2026-401 -> PICKING -> PACKED, then clear label fields to verify ST-3004
    const s = getTradeState();
    const order = s.orders.find((o) => o.id === "OMN-2026-401")!;
    if (order.status === "CONFIRMED") {
      expect(
        (await transitionPost(apiReq("/api/v1/orders/transition", { method: "POST", role: "admin", body: { orderId: order.id, event: "ASSIGN_WAVE" } }))).status,
      ).toBe(200);
    }
    if (order.status === "PICKING") {
      expect(
        (await transitionPost(apiReq("/api/v1/orders/transition", { method: "POST", role: "admin", body: { orderId: order.id, event: "PACK_ORDER" } }))).status,
      ).toBe(200);
    }
    order.sscc18 = undefined;
    order.trackingNo = undefined;

    const noLabelShip = await transitionPost(
      apiReq("/api/v1/orders/transition", {
        method: "POST",
        role: "admin",
        body: { orderId: order.id, event: "SHIP_ORDER" },
      }),
    );
    await expectProblem(noLabelShip, 422, "ST-3004");

    // Generate label via POST /api/v1/orders/[id]/label then ship & invoice
    const genLabel = await labelPost(
      apiReq(`/api/v1/orders/${order.id}/label`, { method: "POST", role: "admin" }),
      { params: Promise.resolve({ id: order.id }) },
    );
    expect(genLabel.status).toBe(200);

    const htmlLabel = await labelGet(
      apiReq(`/api/v1/orders/${order.id}/label`, { method: "GET", role: "admin" }),
      { params: Promise.resolve({ id: order.id }) },
    );
    expect(htmlLabel.status).toBe(200);
    expect(await htmlLabel.text()).toContain("<svg");

    const shipRes = await transitionPost(
      apiReq("/api/v1/orders/transition", {
        method: "POST",
        role: "admin",
        body: { orderId: order.id, event: "SHIP_ORDER" },
      }),
    );
    expect(shipRes.status).toBe(200);

    const invRes = await transitionPost(
      apiReq("/api/v1/orders/transition", {
        method: "POST",
        role: "admin",
        body: { orderId: order.id, event: "ISSUE_INVOICE" },
      }),
    );
    expect(invRes.status).toBe(200);

    const pdfRes = await invoicePdfGet(
      apiReq(`/api/v1/orders/${order.id}/invoice.pdf`, { method: "GET", role: "admin" }),
      { params: Promise.resolve({ id: order.id }) },
    );
    expect(pdfRes.status).toBe(200);
    expect(Buffer.from(await pdfRes.arrayBuffer()).subarray(0, 5).toString("utf8")).toBe("%PDF-");
    assertAuditChainValid();
  });

  it("4. serves barcodes, EDI/HMAC/CSV workbench, scenarios, usability, observability, audit & OpenAPI parity", async () => {
    const bc = await barcodesGet(apiReq("/api/v1/barcodes?text=5350042100414&bcid=ean13", { method: "GET" }));
    expect(bc.status).toBe(200);
    expect(bc.headers.get("content-type")).toContain("image/svg+xml");

    const edi = await integrationsTestPost(
      apiReq("/api/v1/integrations/test", { method: "POST", role: "admin", body: { action: "edi", docType: "850" } }),
    );
    expect(edi.status).toBe(200);

    const wh = await integrationsTestPost(
      apiReq("/api/v1/integrations/test", { method: "POST", role: "admin", body: { action: "webhook", orderId: "OMN-2026-401" } }),
    );
    expect(wh.status).toBe(200);
    const whJson = (await wh.json()) as { validOk: boolean; tamperRejected: boolean };
    expect(whJson.validOk).toBe(true);
    expect(whJson.tamperRejected).toBe(true);

    const sc = await scenarioRunPost(
      apiReq("/api/v1/scenarios/run", { method: "POST", role: "admin", body: { name: "TDD Run", seed: 42 } }),
    );
    expect(sc.status).toBe(200);

    const u = await usabilityGet();
    expect(u.status).toBe(200);

    const obs = await observabilityGet(apiReq("/api/v1/observability", { method: "GET" }));
    expect(obs.status).toBe(200);

    const aud = await auditVerifyGet(apiReq("/api/v1/audit/verify", { method: "GET" }));
    expect(aud.status).toBe(200);
    const audJson = (await aud.json()) as { verification: { valid: boolean } };
    expect(audJson.verification.valid).toBe(true);

    const oa = await openApiGet();
    expect(oa.status).toBe(200);
    const spec = (await oa.json()) as { openapi: string; paths: Record<string, unknown> };
    expect(spec.openapi).toBe("3.1.0");
    for (const p of ["/cart", "/checkout", "/outbox", "/analytics", "/orders/transition"]) {
      expect(spec.paths[p], `Missing OpenAPI path ${p}`).toBeDefined();
    }
  });
});
