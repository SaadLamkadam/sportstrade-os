import { z } from "zod";
import { handleTradeRoute } from "@/lib/api/http";
import { assertRolePermission } from "@/lib/auth/rbac";
import { resolveRequestRole } from "@/lib/auth/session";
import {
  computeBundleAvailability,
  expandBundleOrderToComponentLines,
} from "@/lib/domain/collectionsBundles";
import { appendLedgerEvent, projectInventory } from "@/lib/domain/inventoryLedger";
import { appendAuditEntry } from "@/lib/domain/auditObservabilityFlags";
import { nowUtc, TradeProblemError } from "@/lib/domain/errors";
import { Money } from "@/lib/domain/money";
import { getParityState } from "@/lib/store/shopifyParityStore";
import { buildPublicSnapshot, getTradeState } from "@/lib/store/tradeStore";

const OrderBundleSchema = z.object({
  action: z.literal("order_bundle"),
  bundleSku: z.string().min(2),
  quantity: z.number().int().positive(),
  customerName: z.string().default("Bundle Storefront Buyer"),
});

const WaitlistSchema = z.object({
  action: z.literal("subscribe_waitlist"),
  email: z.string().email(),
  sku: z.string().min(2),
  size: z.string().min(1),
  color: z.string().min(1),
  shopSlug: z.string().default("malta-athletics"),
});

const CreateBundleSchema = z.object({
  action: z.literal("create_bundle"),
  bundleSku: z.string().min(3),
  title: z.string().min(3),
  bundlePriceExVatEur: z.string(),
  components: z.array(
    z.object({
      sku: z.string(),
      size: z.string(),
      color: z.string(),
      qtyPerBundle: z.number().int().positive(),
    }),
  ).min(1),
});

export async function GET() {
  const parity = getParityState();
  const state = getTradeState();
  const projected = projectInventory(state.variants, state.ledgerEvents);
  const bundles = parity.bundles.map((b) => ({
    ...b,
    ...computeBundleAvailability(b, projected),
  }));
  return Response.json({ bundles, waitlist: parity.waitlist });
}

export async function POST(req: Request) {
  return handleTradeRoute(req, "commerce.bundles", async () => {
    const raw = (await req.json()) as { action?: string };
    const parity = getParityState();
    const state = getTradeState();
    const { role } = resolveRequestRole(req, "retailer");

    if (raw.action === "subscribe_waitlist") {
      assertRolePermission(role, "inventory:read");
      const parsed = WaitlistSchema.parse(raw);
      const sub = {
        id: `BIS-${Date.now().toString(36).toUpperCase()}`,
        email: parsed.email,
        sku: parsed.sku.toUpperCase(),
        size: parsed.size,
        color: parsed.color,
        shopSlug: parsed.shopSlug,
        status: "WAITING" as const,
        createdAtUtc: nowUtc(),
        notifiedAtUtc: null,
      };
      parity.waitlist.unshift(sub);
      return { ok: true, subscription: sub };
    }

    if (raw.action === "create_bundle") {
      assertRolePermission(role, "shops:manage");
      const parsed = CreateBundleSchema.parse(raw);
      parity.bundles.unshift({
        bundleSku: parsed.bundleSku.toUpperCase(),
        title: parsed.title,
        bundlePriceExVatEur: Money.parse(parsed.bundlePriceExVatEur).toFixed2(),
        components: parsed.components,
      });
      return { ok: true, bundles: parity.bundles };
    }

    assertRolePermission(role, "shops:checkout");
    const parsed = OrderBundleSchema.parse(raw);
    const bundle = parity.bundles.find((b) => b.bundleSku.toUpperCase() === parsed.bundleSku.toUpperCase());
    if (!bundle) {
      throw new TradeProblemError("ST-4004", 404, "NOT_FOUND", `Bundle "${parsed.bundleSku}" not found.`);
    }

    const projected = projectInventory(state.variants, state.ledgerEvents);
    const expanded = expandBundleOrderToComponentLines(bundle, parsed.quantity, projected);
    const orderId = `OMN-BND-${Date.now().toString(36).toUpperCase()}`;
    const ts = nowUtc();

    for (const line of expanded) {
      const v = state.variants.find((x) => x.sku === line.sku && x.size === line.size && x.color === line.color);
      appendLedgerEvent(state.variants, state.ledgerEvents, {
        idempotencyKey: `bnd-res-${orderId}-${line.sku}-${line.size}`,
        eventType: "STOCK_RESERVED",
        sku: line.sku,
        size: line.size,
        color: line.color,
        warehouseBin: v?.warehouseBin ?? "HF-A01-01",
        quantityDelta: 0,
        reservedDelta: line.quantity,
        referenceId: orderId,
        actorRole: role,
        occurredAtUtc: ts,
      });
    }

    const subtotal = Money.parse(bundle.bundlePriceExVatEur).mulInt(parsed.quantity);
    const vat = subtotal.mulRate("0.18");
    const total = subtotal.add(vat);
    const cost = expanded.reduce(
      (acc, l) => acc.add(Money.parse(l.unitCostEur).mulInt(l.quantity)),
      Money.zero("EUR"),
    );
    const margin = subtotal.sub(cost);
    const totalUnits = expanded.reduce((s, l) => s + l.quantity, 0);

    const order = {
      id: orderId,
      shopSlug: "malta-athletics",
      shopName: "Malta Athletics Flagship",
      channel: "B2C_WEB" as const,
      customerName: parsed.customerName,
      customerCode: "B2C-MT-06",
      taxCode: "MT_VAT_18",
      paymentStatus: "UNPAID" as const,
      status: "CONFIRMED" as const,
      lines: expanded.map((l) => ({
        sku: l.sku,
        size: l.size,
        color: l.color,
        quantity: l.quantity,
        unitPriceEur: l.unitPriceEur,
        unitCostEur: l.unitCostEur,
      })),
      totalUnits,
      subtotalExVatEur: subtotal.toFixed2(),
      vatEur: vat.toFixed2(),
      totalIncVatEur: total.toFixed2(),
      realizedMarginEur: margin.toFixed2(),
      pocketMarginPct: subtotal.units > 0n ? Math.round((Number(margin.units) / Number(subtotal.units)) * 1000) / 10 : 0,
      firedRules: [`bundle-bom:${bundle.bundleSku}`],
      invoiceNo: null,
      createdAtUtc: ts,
    };
    state.orders.unshift(order);
    appendAuditEntry(state.auditChain, role, "BUNDLE_ORDER_CONFIRMED", orderId, { bundleSku: bundle.bundleSku, quantity: parsed.quantity });
    return { ok: true, order, expandedComponents: expanded, snapshot: buildPublicSnapshot(role) };
  });
}
