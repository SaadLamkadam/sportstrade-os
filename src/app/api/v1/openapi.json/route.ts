import { NextResponse } from "next/server";
import { ERROR_CATALOG } from "@/lib/domain/errors";

export async function GET() {
  const spec = {
    openapi: "3.1.0",
    info: {
      title: "SportsTrade OS API (Synthetic Malta-EU Reference)",
      version: "1.0.0",
      description:
        "Omnichannel sports import/export, B2B wholesale credit and price waterfall, event-sourced inventory ledger, Hal Far WMS, and B2C fraud shield API. All data is synthetic.",
    },
    servers: [{ url: "/api/v1" }],
    paths: {
      "/state": { get: { summary: "Get full live synthetic trade state snapshot" } },
      "/state/restore": { post: { summary: "Restore last server-side undo checkpoint with audit record" } },
      "/records": {
        post: { summary: "Create inventory, container, quote, or pick-line record" },
        patch: { summary: "Update inventory, container, quote, or pick-line record" },
        delete: { summary: "Delete inventory, container, quote, or pick-line record" },
      },
      "/shops": {
        post: { summary: "Create, update, or clone a multi-channel storefront shop" },
        delete: { summary: "Delete a storefront shop (admin only)" },
      },
      "/shops/checkout": { post: { summary: "Run json-rules-engine policy check, place order, reserve stock, and queue WMS picks" } },
      "/cart": {
        get: { summary: "Read server-side cart priced from active shop/price-list" },
        post: { summary: "Upsert cart lines and optionally merge guest cart on login" },
        delete: { summary: "Clear server-side cart" },
      },
      "/checkout": { post: { summary: "Honest checkout: SEPA PENDING_PAYMENT order or 503 ST-5003 when Stripe keys are unset" } },
      "/outbox": { get: { summary: "List queued transactional email outbox rows" } },
      "/analytics": { get: { summary: "Ledger-computed operator analytics in JSON or CSV" } },
      "/b2b/quotes/convert": { post: { summary: "Atomically reserve stock and convert approved B2B quote to order" } },
      "/b2b/payments": {
        get: { summary: "List recorded SEPA B2B payments" },
        post: { summary: "Record SEPA payment and lift AR credit hold" },
      },
      "/imports/grn": {
        get: { summary: "List blind GRN receipts" },
        post: { summary: "Record blind GRN receipt against a PO" },
      },
      "/inventory/matrix": { post: { summary: "Bulk size-run matrix upsert with optimistic locking" } },
      "/inventory/transfers": {
        get: { summary: "List inter-location transfer orders" },
        post: { summary: "Create or receive inter-location stock transfer" },
      },
      "/purchasing/po": { post: { summary: "Create purchase order" } },
      "/returns/request": { post: { summary: "Open order-linked RMA return request" } },
      "/wms/pick-scan": { post: { summary: "Record barcode pick scan and advance order picking" } },
      "/wms/reslot": { post: { summary: "Execute ABC warehouse bin reslotting" } },
      "/workflows/articles": {
        get: { summary: "List catalog articles with resolved workflow archetypes, serials, and FEFO lots" },
        post: { summary: "Complete bespoke customization QC or register lot batches / serial units" },
      },
      "/scenarios/cases": {
        get: { summary: "List the 8 deterministic multi-article case scenarios" },
        post: { summary: "Execute single or ALL multi-article case scenarios against cloned or live TradeState" },
      },
      "/orders/transition": { post: { summary: "Transition omnichannel order via XState lifecycle machine (enforces ST-3004 label gate)" } },
      "/scenarios/run": { post: { summary: "Run deterministic counterfactual A/B scenario simulation" } },
      "/usability/evaluate": { get: { summary: "Return 4-persona usability benchmark and Nielsen 10 heuristics report" } },
      "/inventory/events": { post: { summary: "Append idempotent event-sourced ledger event (requires Idempotency-Key)" } },
      "/landed-cost/calculate": { post: { summary: "Calculate exact decimal CIF Malta landed cost across FX and FTA scenarios" } },
      "/containers/clearance": { post: { summary: "Verify EU/Malta customs checklist gate and clear container to stock" } },
      "/b2b/quotes": { post: { summary: "Evaluate B2B order against credit exposure and price waterfall margin guardrail" } },
      "/b2b/quotes/approve": { post: { summary: "Admin-only audited margin/credit guardrail override approval" } },
      "/replenishment/optimize": { post: { summary: "Run seasonal size-curve forecast and safety-stock/MOQ PO optimizer" } },
      "/wms/waves": { post: { summary: "Generate serpentine Hal Far WMS pick wave and emit audit record" } },
      "/returns/grade": { post: { summary: "Grade RMA return into Grade A restock, Grade B refurbish, Grade C supplier claim, or Grade D write-off" } },
      "/b2c/checkout-screen": { post: { summary: "Score B2C order for chargeback and size-sweep fraud signals" } },
      "/flags": { post: { summary: "Admin-only feature flag toggle with audit trail" } },
      "/audit/verify": { get: { summary: "Cryptographically verify the immutable SHA-256 audit hash chain" } },
      "/observability": { get: { summary: "Return structured metrics counters and recent W3C trace spans" } },
    },
    "x-error-catalog": ERROR_CATALOG,
  };
  return NextResponse.json(spec, { headers: { "Cache-Control": "public, max-age=300" } });
}
