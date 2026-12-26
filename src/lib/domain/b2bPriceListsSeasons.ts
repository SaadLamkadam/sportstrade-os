import { assertPositiveIntQuantity, TradeProblemError } from "./errors";
import { Money } from "./money";

export interface B2bVolumeTierBreak {
  minQty: number;
  discountOffWholesalePct: number;
}

export interface B2bPriceList {
  id: string;
  name: string;
  currency: "EUR";
  assignedAccountCodes: string[];
  tierBreaks: B2bVolumeTierBreak[];
  hardMarginFloorPct: number;
}

export interface SeasonalOrderWindow {
  seasonCode: string;
  label: string;
  mode: "PREBOOK_FORWARD" | "AT_ONCE_STOCK";
  linkedContainerNo: string | null;
  depositPct: number;
  closesAtUtc: string;
  open: boolean;
}

export interface PrebookCommitment {
  id: string;
  accountCode: string;
  seasonCode: string;
  linkedContainerNo: string | null;
  lines: Array<{ sku: string; size: string; color: string; quantity: number; unitPriceEur: string }>;
  subtotalExVatEur: string;
  depositRequiredEur: string;
  status: "COMMITTED_AWAITING_VESSEL" | "ALLOCATED_READY_TO_PICK";
  createdAtUtc: string;
  releasedAtUtc?: string | null;
}

export function quoteB2bPriceListLine(input: {
  priceList: B2bPriceList;
  wholesaleListEur: string;
  unitLandedCostEur: string;
  quantity: number;
  adminMarginOverride?: boolean;
}): {
  priceListId: string;
  quantity: number;
  appliedMinQtyTier: number;
  appliedDiscountPct: number;
  unitNetPriceEur: string;
  lineTotalEur: string;
  pocketMarginPct: number;
} {
  const qty = assertPositiveIntQuantity(input.quantity, "quantity", 10000);
  const wholesale = Money.parse(input.wholesaleListEur);
  const cost = Money.parse(input.unitLandedCostEur);

  const sortedTiers = [...input.priceList.tierBreaks].sort((a, b) => b.minQty - a.minQty);
  const matchedTier = sortedTiers.find((t) => qty >= t.minQty) ?? { minQty: 1, discountOffWholesalePct: 0 };

  const discountPerUnit = wholesale.mulRate((matchedTier.discountOffWholesalePct / 100).toFixed(4));
  const unitNet = wholesale.sub(discountPerUnit);
  const lineTotal = unitNet.mulInt(qty);

  const pocketMarginPct =
    unitNet.units > 0n
      ? Math.round((Number(unitNet.sub(cost).units) / Number(unitNet.units)) * 1000) / 10
      : -100;

  if (pocketMarginPct < input.priceList.hardMarginFloorPct && !input.adminMarginOverride) {
    throw new TradeProblemError(
      "ST-2003",
      422,
      "MARGIN_FLOOR_BREACH",
      `Tier break "${matchedTier.minQty}+" yields ${pocketMarginPct}% margin, below hard floor ${input.priceList.hardMarginFloorPct}%.`,
    );
  }

  return {
    priceListId: input.priceList.id,
    quantity: qty,
    appliedMinQtyTier: matchedTier.minQty,
    appliedDiscountPct: matchedTier.discountOffWholesalePct,
    unitNetPriceEur: unitNet.toFixed2(),
    lineTotalEur: lineTotal.toFixed2(),
    pocketMarginPct,
  };
}
