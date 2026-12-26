import { NextRequest, NextResponse } from "next/server";
import { getTradeState } from "@/lib/store/tradeStore";
import { projectInventory } from "@/lib/domain/inventoryLedger";
import { resolveTenantId } from "@/lib/store/tenancy";

export async function GET(req: NextRequest) {
  const tenantId = resolveTenantId(req);
  const { searchParams } = new URL(req.url);
  const format = searchParams.get("format") ?? "json";

  const s = getTradeState();
  const projected = projectInventory(s.variants, s.ledgerEvents);

  const costByKey = new Map(
    s.variants.map((v) => {
      const rec = v as unknown as { unitCostEur?: string | number; landedCostEur?: string | number; msrpExVatEur?: string | number };
      const cost = Number(rec.unitCostEur ?? rec.landedCostEur ?? Number(rec.msrpExVatEur ?? 0) * 0.55);
      return [`${v.sku}|${v.size}|${v.color}`, Number.isFinite(cost) ? cost : 0];
    }),
  );

  const totalOnHand = projected.reduce((sum, p) => sum + p.onHand, 0);
  const totalAvailable = projected.reduce((sum, p) => sum + p.available, 0);
  const totalInventoryValueEur = projected.reduce(
    (sum, p) => sum + p.onHand * (costByKey.get(`${p.sku}|${p.size}|${p.color}`) ?? 0),
    0,
  );
  const totalMsrpValueEur = projected.reduce(
    (sum, p) => sum + p.onHand * Number(p.msrpExVatEur),
    0,
  );
  const blendedGrossMarginPct =
    totalMsrpValueEur > 0
      ? Math.round(((totalMsrpValueEur - totalInventoryValueEur) / totalMsrpValueEur) * 10000) / 100
      : 0;

  const avgSupplierOtifPct =
    s.suppliers.length > 0
      ? Math.round(
          (s.suppliers.reduce((sum, sup) => sum + Number(sup.otifPct), 0) / s.suppliers.length) * 100,
        ) / 100
      : 0;

  const totalArOpenEur = s.retailers.reduce((sum, r) => {
    const rec = r as unknown as { openArEur?: string | number; openInvoicesEur?: string | number; currentBalanceEur?: string | number };
    return sum + Number(rec.openArEur ?? rec.openInvoicesEur ?? rec.currentBalanceEur ?? 0);
  }, 0);
  const totalOverdue60dEur = s.retailers.reduce((sum, r) => {
    const rec = r as unknown as { overdue60dEur?: string | number; overdueEur?: string | number };
    return sum + Number(rec.overdue60dEur ?? rec.overdueEur ?? 0);
  }, 0);
  const returnsCount = (s as unknown as { rmas?: unknown[]; returnRecords?: unknown[] }).rmas?.length
    ?? (s as unknown as { returnRecords?: unknown[] }).returnRecords?.length
    ?? 0;
  const ordersCount = s.orders.length;
  const returnsRatePct =
    ordersCount > 0 ? Math.round((returnsCount / ordersCount) * 10000) / 100 : 0;

  const summary = {
    tenantId,
    dataLabel: "SYNTHETIC_LEDGER_COMPUTED",
    generatedAtUtc: new Date().toISOString(),
    metrics: {
      totalOnHandUnits: totalOnHand,
      totalAvailableUnits: totalAvailable,
      inventoryCostEur: Number(totalInventoryValueEur.toFixed(2)),
      blendedGrossMarginPct,
      avgSupplierOtifPct,
      totalArOpenEur: Number(totalArOpenEur.toFixed(2)),
      totalOverdue60dEur: Number(totalOverdue60dEur.toFixed(2)),
      ordersCount,
      returnsCount,
      returnsRatePct,
    },
    stockCoverBySku: projected.map((p) => ({
      sku: p.sku,
      size: p.size,
      color: p.color,
      onHand: p.onHand,
      available: p.available,
      unitCostEur: costByKey.get(`${p.sku}|${p.size}|${p.color}`) ?? 0,
      msrpExVatEur: Number(p.msrpExVatEur),
    })),
  };

  if (format === "csv") {
    const header = "sku,size,color,onHand,available,unitCostEur,msrpExVatEur";
    const rows = summary.stockCoverBySku.map(
      (r) => `${r.sku},${r.size},${r.color},${r.onHand},${r.available},${r.unitCostEur},${r.msrpExVatEur}`,
    );
    return new NextResponse([header, ...rows].join("\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="sportstrade-analytics.csv"',
      },
    });
  }

  return NextResponse.json({ ok: true, ...summary });
}
