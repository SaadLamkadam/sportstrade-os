import { assertPositiveIntQuantity, nowUtc, TradeProblemError } from "./errors";
import { Money } from "./money";

export interface ProductCollection {
  slug: string;
  title: string;
  seoDescription: string;
  mode: "SMART_CATEGORY" | "MANUAL_SKUS";
  matchCategories?: string[];
  manualSkus?: string[];
  featured: boolean;
}

export interface BundleComponentSpec {
  sku: string;
  size: string;
  color: string;
  qtyPerBundle: number;
}

export interface ProductBundleKit {
  bundleSku: string;
  title: string;
  bundlePriceExVatEur: string;
  components: BundleComponentSpec[];
}

export interface ProjectedInvRef {
  sku: string;
  size: string;
  color: string;
  available: number;
  unitLandedCostEur: string;
  msrpExVatEur: string;
}

export interface ExpandedBundleLine {
  sku: string;
  size: string;
  color: string;
  quantity: number;
  unitCostEur: string;
  unitPriceEur: string;
  lineTotalExVatEur: string;
}

export interface BackInStockSubscription {
  id: string;
  email: string;
  sku: string;
  size: string;
  color: string;
  shopSlug: string;
  status: "WAITING" | "NOTIFIED";
  createdAtUtc: string;
  notifiedAtUtc?: string | null;
}

export function resolveCollectionSkus(
  collection: ProductCollection,
  variants: Array<{ sku: string; category: string }>,
): string[] {
  if (collection.mode === "MANUAL_SKUS") {
    return [...new Set(collection.manualSkus ?? [])];
  }
  const cats = new Set((collection.matchCategories ?? []).map((c) => c.toLowerCase()));
  const matched = variants
    .filter((v) => cats.has(v.category.toLowerCase()))
    .map((v) => v.sku);
  return [...new Set(matched)];
}

export function computeBundleAvailability(
  bundle: ProductBundleKit,
  projectedInventory: ProjectedInvRef[],
): {
  availableBundles: number;
  limitingComponentSku: string | null;
  componentCostTotalEur: string;
  componentMsrpTotalEur: string;
  bundleMarginPct: number;
} {
  let minBundles = Number.POSITIVE_INFINITY;
  let limitingSku: string | null = null;
  let costTotal = Money.zero("EUR");
  let msrpTotal = Money.zero("EUR");

  for (const comp of bundle.components) {
    const match = projectedInventory.find(
      (i) => i.sku === comp.sku && i.size === comp.size && i.color === comp.color,
    );
    if (!match) {
      return {
        availableBundles: 0,
        limitingComponentSku: comp.sku,
        componentCostTotalEur: "0.00",
        componentMsrpTotalEur: "0.00",
        bundleMarginPct: 0,
      };
    }
    const possible = Math.floor(Math.max(0, match.available) / Math.max(1, comp.qtyPerBundle));
    if (possible < minBundles) {
      minBundles = possible;
      limitingSku = comp.sku;
    }
    costTotal = costTotal.add(Money.parse(match.unitLandedCostEur).mulInt(comp.qtyPerBundle));
    msrpTotal = msrpTotal.add(Money.parse(match.msrpExVatEur).mulInt(comp.qtyPerBundle));
  }

  const price = Money.parse(bundle.bundlePriceExVatEur);
  const marginPct =
    price.units > 0n
      ? Math.round((Number(price.sub(costTotal).units) / Number(price.units)) * 1000) / 10
      : 0;

  return {
    availableBundles: Number.isFinite(minBundles) ? minBundles : 0,
    limitingComponentSku: limitingSku,
    componentCostTotalEur: costTotal.toFixed2(),
    componentMsrpTotalEur: msrpTotal.toFixed2(),
    bundleMarginPct: marginPct,
  };
}

export function expandBundleOrderToComponentLines(
  bundle: ProductBundleKit,
  bundleQty: number,
  projectedInventory: ProjectedInvRef[],
): ExpandedBundleLine[] {
  const qty = assertPositiveIntQuantity(bundleQty, "quantity", 500);
  const resolved = bundle.components.map((comp) => {
    const match = projectedInventory.find(
      (i) => i.sku === comp.sku && i.size === comp.size && i.color === comp.color,
    );
    const needed = comp.qtyPerBundle * qty;
    if (!match || match.available < needed) {
      throw new TradeProblemError(
        "ST-1002",
        422,
        "INSUFFICIENT_AVAILABLE_STOCK",
        `Bundle "${bundle.bundleSku}" component "${comp.sku}" (${comp.size}) needs ${needed} units but only ${match?.available ?? 0} available.`,
      );
    }
    return { comp, match, needed };
  });

  const weights = resolved.map((r) =>
    Math.max(1, Number(Money.parse(r.match.msrpExVatEur).mulInt(r.needed).units)),
  );
  const bundleTotal = Money.parse(bundle.bundlePriceExVatEur).mulInt(qty);
  const allocated = bundleTotal.allocateByWeights(weights);

  return resolved.map((r, idx) => {
    const lineTotal = allocated[idx];
    const unitPrice = Money.parse((Number(lineTotal.toFixed2()) / r.needed).toFixed(2));
    return {
      sku: r.comp.sku,
      size: r.comp.size,
      color: r.comp.color,
      quantity: r.needed,
      unitCostEur: r.match.unitLandedCostEur,
      unitPriceEur: unitPrice.toFixed2(),
      lineTotalExVatEur: lineTotal.toFixed2(),
    };
  });
}

export function matchWaitlistForReplenishment(
  subscriptions: BackInStockSubscription[],
  sku: string,
  size: string,
  color: string,
  newAvailable: number,
  nowIsoUtc?: string,
): BackInStockSubscription[] {
  if (newAvailable <= 0) return [];
  const ts = nowIsoUtc ?? nowUtc();
  const notified: BackInStockSubscription[] = [];
  for (const sub of subscriptions) {
    if (
      sub.status === "WAITING" &&
      sub.sku.toUpperCase() === sku.toUpperCase() &&
      sub.size.toUpperCase() === size.toUpperCase() &&
      sub.color.toLowerCase() === color.toLowerCase()
    ) {
      sub.status = "NOTIFIED";
      sub.notifiedAtUtc = ts;
      notified.push(sub);
    }
  }
  return notified;
}
