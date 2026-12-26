import type { WarehouseLocationId } from "./inventoryLedger";
import type { ArticleWorkflowType } from "./articleWorkflows";
import { Money } from "./money";

export interface PosSaleReceipt {
  id: string;
  orderId: string;
  totalIncVatEur: string;
  vatEur: string;
  tenderType: "POS_SANDBOX_TENDER" | "GIFT_CARD_STORE_CREDIT";
  itemCount: number;
  promoCode?: string | null;
  giftCardCode?: string | null;
  createdAtUtc: string;
}

export interface PosRegisterSession {
  registerId: string;
  label: string;
  locationId: WarehouseLocationId;
  shopSlug: string;
  openedAtUtc: string;
  transactions: PosSaleReceipt[];
}

export interface CartonSpec {
  code: "CARTON-S" | "CARTON-M" | "CARTON-L" | "CARTON-ADR-HZ";
  maxVolumeLiters: number;
  maxWeightKg: number;
  surfaceOnly: boolean;
}

export interface CartonizeInputLine {
  sku: string;
  quantity: number;
  unitVolumeLiters: number;
  unitWeightKg: number;
  isHazmat: boolean;
}

export interface PackedCarton {
  cartonNo: number;
  cartonCode: CartonSpec["code"];
  containsHazmat: boolean;
  surfaceOnly: boolean;
  usedVolumeLiters: number;
  usedWeightKg: number;
  items: Array<{ sku: string; quantity: number; isHazmat: boolean }>;
}

const STANDARD_CARTONS: CartonSpec[] = [
  { code: "CARTON-S", maxVolumeLiters: 12, maxWeightKg: 5, surfaceOnly: false },
  { code: "CARTON-M", maxVolumeLiters: 32, maxWeightKg: 15, surfaceOnly: false },
  { code: "CARTON-L", maxVolumeLiters: 68, maxWeightKg: 25, surfaceOnly: false },
];

const HAZMAT_CARTON: CartonSpec = {
  code: "CARTON-ADR-HZ",
  maxVolumeLiters: 24,
  maxWeightKg: 12,
  surfaceOnly: true,
};

function packGroup(
  lines: CartonizeInputLine[],
  isHazmatGroup: boolean,
  startNo: number,
): PackedCarton[] {
  const cartons: PackedCarton[] = [];
  let current: PackedCarton | null = null;
  let cartonNo = startNo;
  const maxVol = isHazmatGroup ? HAZMAT_CARTON.maxVolumeLiters : 68;
  const maxWt = isHazmatGroup ? HAZMAT_CARTON.maxWeightKg : 25;

  for (const line of lines) {
    let remaining = Math.max(0, Math.floor(line.quantity));
    while (remaining > 0) {
      if (
        !current ||
        current.usedVolumeLiters + line.unitVolumeLiters > maxVol ||
        current.usedWeightKg + line.unitWeightKg > maxWt
      ) {
        if (current) cartons.push(current);
        current = {
          cartonNo: cartonNo++,
          cartonCode: isHazmatGroup ? "CARTON-ADR-HZ" : "CARTON-S",
          containsHazmat: isHazmatGroup,
          surfaceOnly: isHazmatGroup,
          usedVolumeLiters: 0,
          usedWeightKg: 0,
          items: [],
        };
      }
      const existing = current.items.find((i) => i.sku === line.sku);
      if (existing) existing.quantity += 1;
      else current.items.push({ sku: line.sku, quantity: 1, isHazmat: isHazmatGroup });
      current.usedVolumeLiters = Math.round((current.usedVolumeLiters + line.unitVolumeLiters) * 100) / 100;
      current.usedWeightKg = Math.round((current.usedWeightKg + line.unitWeightKg) * 100) / 100;
      remaining -= 1;
    }
  }
  if (current) cartons.push(current);

  if (!isHazmatGroup) {
    for (const c of cartons) {
      const fit = STANDARD_CARTONS.find(
        (spec) => c.usedVolumeLiters <= spec.maxVolumeLiters && c.usedWeightKg <= spec.maxWeightKg,
      );
      c.cartonCode = fit?.code ?? "CARTON-L";
    }
  }
  return cartons;
}

export function cartonizeOrderLines(lines: CartonizeInputLine[]): {
  totalCartons: number;
  hazmatParcelCount: number;
  standardParcelCount: number;
  cartons: PackedCarton[];
} {
  const stdLines = lines.filter((l) => !l.isHazmat && l.quantity > 0);
  const hzLines = lines.filter((l) => l.isHazmat && l.quantity > 0);
  const stdCartons = packGroup(stdLines, false, 1);
  const hzCartons = packGroup(hzLines, true, stdCartons.length + 1);
  const cartons = [...stdCartons, ...hzCartons];
  return {
    totalCartons: cartons.length,
    hazmatParcelCount: hzCartons.length,
    standardParcelCount: stdCartons.length,
    cartons,
  };
}

export function recommendPutawayBin(input: {
  workflowType?: ArticleWorkflowType;
  abcZone: "A" | "B" | "C";
  locationId?: WarehouseLocationId;
}): string {
  if (input.locationId === "LOC-OUTLET-QA") return "QA-O01-01";
  if (input.locationId === "LOC-SLIEMA-RET") return "SL-R01-01";
  if (input.workflowType === "HAZMAT_PRESSURIZED_LIION") return "HF-HZ-01";
  if (input.workflowType === "FEFO_EXPIRY_NUTRITION") return "HF-FEFO-01";
  if (input.workflowType === "BESPOKE_CLUB_CUSTOMIZATION") return "HF-CUST-01";
  if (input.abcZone === "A") return "HF-A01-01";
  if (input.abcZone === "B") return "HF-B02-01";
  return "HF-C05-01";
}

export function buildPosZReadSummary(registerId: string, transactions: PosSaleReceipt[]) {
  let gross = Money.zero("EUR");
  let vat = Money.zero("EUR");
  let sandboxTender = Money.zero("EUR");
  let giftCardTender = Money.zero("EUR");
  let itemsSold = 0;

  for (const tx of transactions) {
    const t = Money.parse(tx.totalIncVatEur);
    gross = gross.add(t);
    vat = vat.add(Money.parse(tx.vatEur));
    itemsSold += tx.itemCount;
    if (tx.tenderType === "GIFT_CARD_STORE_CREDIT") giftCardTender = giftCardTender.add(t);
    else sandboxTender = sandboxTender.add(t);
  }

  return {
    registerId,
    receiptCount: transactions.length,
    itemsSold,
    grossSalesEur: gross.toFixed2(),
    vatCollectedEur: vat.toFixed2(),
    sandboxTenderEur: sandboxTender.toFixed2(),
    giftCardTenderEur: giftCardTender.toFixed2(),
    generatedAtUtc: new Date().toISOString(),
  };
}
