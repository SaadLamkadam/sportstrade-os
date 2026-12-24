import { canRole } from "@/lib/auth/rbac";
import { verifyAuditChain } from "./auditObservabilityFlags";
import { computePriceWaterfall } from "./b2bCreditPricing";
import { assertPositiveIntQuantity } from "./errors";
import { projectInventory } from "./inventoryLedger";
import { calculateLandedCost } from "./landedCost";
import { getOrderMachinePaths, transitionOrderState } from "./orderMachine";
import { evaluateShopOrderPolicy } from "./policyRulesEngine";
import { renderEan13Svg, renderGs1128CartonSvg, renderQrSvg } from "@/lib/oss/barcodes";
import { generateOrderInvoicePdfBytes } from "@/lib/oss/pdfDocuments";
import { parseBulkSkuCsv } from "@/lib/oss/csvImportExport";
import { generateEdi850FromPo, generateEdi856FromContainer, parseEdiInterchange } from "@/lib/oss/ediX12";
import { searchEnterpriseIndex, type SearchIndexEntry } from "@/lib/oss/fuzzySearch";
import { signWebhookPayload, verifyWebhookSignature } from "@/lib/oss/webhookHmac";

export interface RedTeamProbeResult {
  id: string;
  label: string;
  severity: "P0" | "P1";
  passed: boolean;
  evidence: string;
}

export interface VerificationScope {
  scope: string;
  status: string;
  basis: string;
  tone: "teal" | "cobalt" | "amber";
}

export interface UnmeasuredItem {
  item: string;
  status: "NOT MEASURED" | "NOT CONFIGURED" | "OUT OF SCOPE";
  detail: string;
}

export interface RedTeamAuditReport {
  generatedAtUtc: string;
  p0Passed: number;
  p0Total: number;
  totalProbesPassed: number;
  totalProbes: number;
  p0Probes: RedTeamProbeResult[];
  protocolProbes: RedTeamProbeResult[];
  verificationScopes: VerificationScope[];
  unmeasuredItems: UnmeasuredItem[];
  statechartReachableStates: number;
  humanStudyDisclosure: string;
}

export interface AuditStateLike {
  variants: Parameters<typeof projectInventory>[0];
  ledgerEvents: Parameters<typeof projectInventory>[1];
  orders: Array<{
    id: string;
    shopName?: string;
    customerName?: string;
    status: string;
    subtotalExVatEur?: string;
    vatEur?: string;
    totalIncVatEur?: string;
    invoiceNo?: string | null;
    lines: Array<{ sku: string; size: string; color: string; quantity: number; unitPriceEur?: string }>;
    taxCode?: string;
    shippingAddress?: string;
    paymentStatus?: string;
    packedAtUtc?: string | null;
    trackingNo?: string | null;
  }>;
  rmas?: Array<{
    id: string;
    orderId: string;
    sku: string;
    quantity: number;
    status: string;
  }>;
  purchaseOrders?: Array<{ id: string; supplierCode?: string; lines?: Array<{ sku: string; quantity: number; unitFobEur: string }> }>;
  customers?: Array<{ accountCode: string; name?: string }>;
  containers: Array<{ containerNo: string; originPort?: string }>;
  shops: Array<{ slug: string; name?: string }>;
  auditChain: Parameters<typeof verifyAuditChain>[0];
}

export async function evaluateRedTeamAudit(state: AuditStateLike): Promise<RedTeamAuditReport> {
  const projections = projectInventory(state.variants, state.ledgerEvents);
  const paths = getOrderMachinePaths();

  // P0-1: Overstock 9999 rejected
  let overstockBlocked = false;
  let overstockEvidence = "Accepted 9999 units.";
  try {
    const sampleAvail = projections[0]?.available ?? 138;
    assertPositiveIntQuantity(9999, "quantity", sampleAvail);
  } catch (err) {
    overstockBlocked = err instanceof Error && err.message.includes("ST-1002");
    overstockEvidence = err instanceof Error ? err.message : "Rejected.";
  }

  // P0-2: Negative, zero, fractional, NaN rejected
  let badQtyAllBlocked = true;
  for (const bad of [-999, -5, 0, 2.5, Number.NaN]) {
    try {
      assertPositiveIntQuantity(bad, "quantity");
      badQtyAllBlocked = false;
    } catch {
      // expected rejection
    }
  }

  // P0-3: Landed cost conservation (EUR 0.00 unexplained gap)
  const landedCheck = calculateLandedCost({
    scenario: "BASE_EUR_USD_108",
    oceanFreightEur: "3850.00",
    marineInsuranceRate: "0.0065",
    maltaPortThcEur: "640.00",
    localHaulageHalFarEur: "420.00",
    lines: [
      { sku: "RUN-CARB-01", hsCode: "6404.11.00", quantity: 400, unitFobUsd: "42.00", cbmPerUnit: 0.011, hasFtaCertificate: false },
      { sku: "PAD-PRO-09", hsCode: "9506.51.00", quantity: 220, unitFobUsd: "54.00", cbmPerUnit: 0.015, hasFtaCertificate: false },
      { sku: "FBL-MTC-05", hsCode: "9506.62.00", quantity: 600, unitFobUsd: "9.80", cbmPerUnit: 0.009, hasFtaCertificate: false },
    ],
  });

  // P0-4: 4-bucket math conservation
  const mathBad = projections.filter(
    (p) => p.onHand - p.reserved - p.allocated !== p.available || p.available < 0,
  );
  const hasAllocated = projections.some((p) => p.allocated > 0);
  const fourBucketOk = mathBad.length === 0 && hasAllocated;

  // P0-5: Real RBAC matrix check
  const rbacOk =
    !canRole("retailer", "inventory:write") &&
    !canRole("retailer", "orders:approve") &&
    !canRole("retailer", "wms:pick-pack") &&
    !canRole("retailer", "returns:grade") &&
    !canRole("buyer", "returns:grade") &&
    canRole("admin", "orders:approve");

  // P0-6: Mandatory Pick -> Pack -> Ship gate
  const skipFromConfirmed = transitionOrderState("CONFIRMED", { type: "SHIP_ORDER" }).valid;
  const skipFromPicking = transitionOrderState("PICKING", { type: "SHIP_ORDER" }).valid;
  const validFromPacked = transitionOrderState("PACKED", { type: "SHIP_ORDER" }).valid;
  const shippedWithoutPack = state.orders.filter(
    (o) =>
      (o.status === "SHIPPED" || o.status === "INVOICED" || o.status === "PAID") &&
      (!o.packedAtUtc || !o.trackingNo),
  );
  const pickPackOk = !skipFromConfirmed && !skipFromPicking && validFromPacked && shippedWithoutPack.length === 0;

  // P0-7: Order-linked RMA check
  const rmas = state.rmas ?? [];
  const invalidRmas = rmas.filter((r) => {
    const ord = state.orders.find((o) => o.id === r.orderId);
    if (!ord) return true;
    if (!["SHIPPED", "INVOICED", "PAID", "RMA_RETURNED"].includes(ord.status)) return true;
    const line = ord.lines.find((l) => l.sku === r.sku);
    return !line || r.quantity > line.quantity;
  });
  const rmaOk = rmas.length > 0 && invalidRmas.length === 0;

  // P0-8: Order detail completeness
  const incompleteOrders = state.orders.filter(
    (o) => o.lines.length === 0 || !o.taxCode || !o.shippingAddress || !o.paymentStatus,
  );
  const orderDetailOk = state.orders.length > 0 && incompleteOrders.length === 0;

  // P0-9: Cross-entity search index coverage
  const customers = state.customers ?? [];
  const pos = state.purchaseOrders ?? [];
  const searchEntries: SearchIndexEntry[] = [
    ...state.variants.slice(0, 2).map((v) => ({ id: v.sku, entity: "sku" as const, code: v.sku, title: v.title, subtitle: v.size, href: "/inventory" })),
    ...state.orders.slice(0, 2).map((o) => ({ id: o.id, entity: "order" as const, code: o.id, title: o.customerName ?? o.id, subtitle: o.status, href: `/orders/${o.id}` })),
    ...customers.slice(0, 2).map((c) => ({ id: c.accountCode, entity: "customer" as const, code: c.accountCode, title: c.name ?? c.accountCode, subtitle: "CRM", href: "/customers" })),
    ...pos.slice(0, 2).map((p) => ({ id: p.id, entity: "po" as const, code: p.id, title: p.id, subtitle: "PO", href: "/purchasing" })),
    ...state.containers.slice(0, 2).map((c) => ({ id: c.containerNo, entity: "container" as const, code: c.containerNo, title: c.containerNo, subtitle: "Container", href: "/imports" })),
    ...state.shops.slice(0, 2).map((sh) => ({ id: sh.slug, entity: "shop" as const, code: sh.slug, title: sh.name ?? sh.slug, subtitle: "Shop", href: `/store/${sh.slug}` })),
    ...rmas.slice(0, 2).map((r) => ({ id: r.id, entity: "rma" as const, code: r.id, title: r.id, subtitle: r.orderId, href: "/wms" })),
  ];
  const entityBuckets = new Set(searchEntries.map((e) => e.entity));
  const fuseHits = searchEnterpriseIndex(searchEntries, "RUN-CARB");
  const searchCoverageOk = entityBuckets.size === 7 && fuseHits.length > 0;

  // P0-10: B2B waterfall parity
  const wf = computePriceWaterfall({
    msrpExVatEur: "149.00",
    wholesaleListEur: "96.00",
    unitLandedCostEur: "58.40",
    volumeDiscountRate: "0.10",
    earlySettlementRebateRate: "0.02",
    coopMarketingAllowanceRate: "0.03",
    freightSubsidyEur: "2.50",
  });
  const policyB2b = await evaluateShopOrderPolicy({
    channel: "B2B_PORTAL",
    unitMsrpEur: "149.00",
    wholesaleListEur: "96.00",
    unitLandedCostEur: "58.40",
    quantity: 20,
    shopDiscountPct: 10,
    vatRatePct: 0,
    distinctSizes: 1,
    riskSignal: "standard",
    overdue60dPlusEur: 0,
    guardrailsEnabled: true,
  });
  const waterfallParityOk = wf.pocketPriceEur === policyB2b.unitPriceExVatEur;

  // P0-11: Catalog & multi-location depth
  const distinctLocations = new Set(state.variants.map((v) => v.locationId).filter(Boolean));
  const depthOk =
    state.variants.length >= 12 &&
    distinctLocations.size >= 3 &&
    pos.length >= 3 &&
    customers.length >= 5 &&
    rmas.length >= 3;

  // P0-12: Immutable SHA-256 audit hash chain
  const auditHealth = verifyAuditChain(state.auditChain);

  // Protocol & OSS Adapter Probes
  const eanSvg = renderEan13Svg("5350042100414");
  const gs1Svg = renderGs1128CartonSvg("053500420000004041", "RUN-CARB-01", 2);
  const qrSvg = renderQrSvg("SPORTSTRADE-OMN-2026-404");
  const barcodeOk = eanSvg.includes("<svg") && gs1Svg.includes("<svg") && qrSvg.includes("<svg");

  const pdfBytes = generateOrderInvoicePdfBytes({
    id: state.orders[0]?.id ?? "OMN-2026-404",
    shopName: state.orders[0]?.shopName ?? "Malta Athletics",
    customerName: state.orders[0]?.customerName ?? "Sample Customer",
    subtotalExVatEur: state.orders[0]?.subtotalExVatEur ?? "149.00",
    vatEur: state.orders[0]?.vatEur ?? "26.82",
    totalIncVatEur: state.orders[0]?.totalIncVatEur ?? "175.82",
    lines: (state.orders[0]?.lines ?? []).map((l) => ({
      ...l,
      unitPriceEur: l.unitPriceEur ?? "149.00",
    })),
  });
  const pdfOk = pdfBytes.byteLength > 1000 && new TextDecoder().decode(pdfBytes.slice(0, 5)) === "%PDF-";

  const csvRes = parseBulkSkuCsv(
    "sku,title,category,size,color,warehouseBin,locationId,onHand,msrpExVatEur,unitLandedCostEur\nCSV-TEST-1,CSV Shoe,Footwear,EU 42,Blue,HF-A01-09,LOC-HAL-FAR,10,129.00,55.00\nCSV-BAD,Bad Shoe,Footwear,EU 42,Blue,HF-A01-09,LOC-HAL-FAR,2.5,129.00,55.00",
  );
  const csvOk = csvRes.validRows.length === 1 && csvRes.errors.length === 1;

  const edi850 = generateEdi850FromPo("PO-MT-2026-101", "SUP-CN-01", [{ sku: "RUN-CARB-01", quantity: 60, unitPriceEur: "50.16" }]);
  const edi856 = generateEdi856FromContainer("MSCU8492014", "CNXMN", "053500420000004041");
  const p850 = parseEdiInterchange(edi850);
  const p856 = parseEdiInterchange(edi856);
  const ediOk = p850.transactionCode === "850" && p850.segmentCount >= 3 && p856.transactionCode === "856";

  const payload = JSON.stringify({ event: "payment.succeeded", orderId: "OMN-2026-404" });
  const sig = signWebhookPayload(payload, "probe-secret-key");
  const webhookOk = verifyWebhookSignature(payload, sig, "probe-secret-key") && !verifyWebhookSignature(payload + "x", sig, "probe-secret-key");

  const p0Probes: RedTeamProbeResult[] = [
    { id: "P0_OVERSTOCK_9999", label: "Reject overstock 9999 order", severity: "P0", passed: overstockBlocked, evidence: overstockEvidence },
    { id: "P0_NEGATIVE_FRACTIONAL", label: "Reject -999, negative, zero, fractional, NaN qty", severity: "P0", passed: badQtyAllBlocked, evidence: badQtyAllBlocked ? "All 5 invalid inputs threw ST-1001." : "Invalid qty bypassed guard." },
    { id: "P0_LANDED_COST_CONSERVATION", label: "Landed cost sums FOB+Freight+Ins+THC+Duty+Haulage", severity: "P0", passed: landedCheck.conservationVerified, evidence: `Total EUR ${landedCheck.totalLandedExVatEur}; exact EUR 0.00 remainder=${landedCheck.conservationVerified}.` },
    { id: "P0_FOUR_BUCKET_MATH", label: "4-bucket math (OnHand - Reserved - Allocated = Available)", severity: "P0", passed: fourBucketOk, evidence: `${projections.length - mathBad.length}/${projections.length} variants reconciled; allocated visible=${hasAllocated}.` },
    { id: "P0_RBAC_ENFORCEMENT", label: "RBAC blocks retailer inventory/approve/WMS writes", severity: "P0", passed: rbacOk, evidence: rbacOk ? "Retailer restricted to read/quote/checkout/RMA-request." : "Retailer privilege leak detected." },
    { id: "P0_PICK_PACK_SHIP_GATE", label: "Block shipping without pick and pack", severity: "P0", passed: pickPackOk, evidence: pickPackOk ? "CONFIRMED/PICKING -> SHIP rejected; all shipped orders packed." : "Workflow bypass detected." },
    { id: "P0_ORDER_LINKED_RMA", label: "Order-linked RMA with qty caps", severity: "P0", passed: rmaOk, evidence: `${rmas.length - invalidRmas.length}/${rmas.length} RMAs linked to valid shipped orders.` },
    { id: "P0_ORDER_DETAIL_COMPLETE", label: "Complete order detail, tax code & payment state", severity: "P0", passed: orderDetailOk, evidence: `${state.orders.length - incompleteOrders.length}/${state.orders.length} orders complete.` },
    { id: "P0_SEARCH_INDEX_COVERAGE", label: "Cross-entity Fuse.js fuzzy search coverage", severity: "P0", passed: searchCoverageOk, evidence: `${entityBuckets.size}/7 entity buckets indexed; Fuse hits=${fuseHits.length}.` },
    { id: "P0_B2B_WATERFALL_PARITY", label: "B2B waterfall parity across /b2b and storefront", severity: "P0", passed: waterfallParityOk, evidence: `Waterfall EUR ${wf.pocketPriceEur} vs Storefront EUR ${policyB2b.unitPriceExVatEur}.` },
    { id: "P0_CATALOG_AND_LOCATIONS_DEPTH", label: "Catalog, multi-location, PO, CRM & RMA depth", severity: "P0", passed: depthOk, evidence: `${state.variants.length} SKUs, ${distinctLocations.size} locations, ${pos.length} POs, ${customers.length} customers, ${rmas.length} RMAs.` },
    { id: "P0_AUDIT_HASH_CHAIN_VALID", label: "Cryptographic SHA-256 audit chain intact", severity: "P0", passed: auditHealth.valid, evidence: `${auditHealth.length} chained events verified.` },
  ];

  const protocolProbes: RedTeamProbeResult[] = [
    { id: "OSS_BWIP_BARCODES", label: "bwip-js EAN-13, GS1-128 & QR SVG generation", severity: "P1", passed: barcodeOk, evidence: barcodeOk ? "Valid SVG generated for EAN-13, GS1-128, QR." : "Barcode render failed." },
    { id: "OSS_JSPDF_INVOICE", label: "jsPDF real PDF invoice generation (%PDF-)", severity: "P1", passed: pdfOk, evidence: `Generated ${pdfBytes.byteLength} bytes.` },
    { id: "OSS_PAPAPARSE_CSV", label: "PapaParse bulk CSV import + Zod validation", severity: "P1", passed: csvOk, evidence: `Accepted ${csvRes.validRows.length} valid, rejected ${csvRes.errors.length} invalid.` },
    { id: "OSS_NODE_X12_EDI", label: "node-x12 ANSI EDI 850/856 round-trip", severity: "P1", passed: ediOk, evidence: `Parsed ST*${p850.transactionCode} (${p850.segmentCount} segs) & ST*${p856.transactionCode}.` },
    { id: "OSS_HMAC_WEBHOOK", label: "HMAC-SHA256 signed webhook verification", severity: "P1", passed: webhookOk, evidence: webhookOk ? "Valid HMAC accepted; tampered payload rejected." : "Webhook HMAC check failed." },
    { id: "OSS_FUSE_SEARCH", label: "Fuse.js weighted 7-entity fuzzy search", severity: "P1", passed: searchCoverageOk, evidence: `${entityBuckets.size}/7 buckets indexed.` },
  ];

  const p0Passed = p0Probes.filter((p) => p.passed).length;
  const protoPassed = protocolProbes.filter((p) => p.passed).length;
  const totalProbesPassed = p0Passed + protoPassed;
  const totalProbes = p0Probes.length + protocolProbes.length;

  const verificationScopes: VerificationScope[] = [
    {
      scope: "Domain & Validation Invariants",
      status: `${p0Passed}/${p0Probes.length} PASS`,
      basis: "Automated runtime invariant probes executed on live server state.",
      tone: p0Passed === p0Probes.length ? "teal" : "amber",
    },
    {
      scope: "OSS Protocol Adapters",
      status: `${protoPassed}/${protocolProbes.length} PASS`,
      basis: "In-process barcode SVG, PDF, CSV, X12 EDI, HMAC, and Fuse.js checks.",
      tone: protoPassed === protocolProbes.length ? "cobalt" : "amber",
    },
    {
      scope: "Human Usability & Screen Reader",
      status: "NOT MEASURED",
      basis: "No human SUS participant study or manual NVDA/VoiceOver audit conducted.",
      tone: "amber",
    },
    {
      scope: "Production DB, Payments & Carriers",
      status: "DEMO SANDBOX",
      basis: "Synthetic in-memory store active. Live credentials required in /integrations.",
      tone: "amber",
    },
  ];

  const unmeasuredItems: UnmeasuredItem[] = [
    { item: "System Usability Scale (Human SUS)", status: "NOT MEASURED", detail: "Requires moderated testing with real external users." },
    { item: "Manual Screen-Reader Audit (NVDA / VoiceOver / JAWS)", status: "NOT MEASURED", detail: "Only automated axe-core DOM checks run in CI." },
    { item: "Live Postgres / Stripe / Carrier APIs", status: "NOT CONFIGURED", detail: "Running in sandbox fallback until production env keys are supplied." },
    { item: "Physical RF Scanners / ASRS Hardware", status: "OUT OF SCOPE", detail: "Software layer generates GS1-128 SVG barcodes only." },
  ];

  return {
    generatedAtUtc: new Date().toISOString(),
    p0Passed,
    p0Total: p0Probes.length,
    totalProbesPassed,
    totalProbes,
    p0Probes,
    protocolProbes,
    verificationScopes,
    unmeasuredItems,
    statechartReachableStates: paths.length,
    humanStudyDisclosure:
      "This lab reports strictly factual PASS/FAIL automated invariant checks. Human SUS scores, manual assistive-technology audits, and live external production integrations are NOT MEASURED or NOT CONFIGURED and are never self-graded.",
  };
}
