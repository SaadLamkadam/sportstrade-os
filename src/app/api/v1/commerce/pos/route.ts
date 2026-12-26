import { z } from "zod";
import { handleTradeRoute } from "@/lib/api/http";
import { assertRolePermission } from "@/lib/auth/rbac";
import { resolveRequestRole } from "@/lib/auth/session";
import { postBalancedJournalEntry } from "@/lib/domain/accountingThreeWayMatch";
import { appendAuditEntry } from "@/lib/domain/auditObservabilityFlags";
import { nowUtc, TradeProblemError } from "@/lib/domain/errors";
import { appendLedgerEvent, projectInventory } from "@/lib/domain/inventoryLedger";
import { Money } from "@/lib/domain/money";
import { buildPosZReadSummary } from "@/lib/domain/posAndCartonization";
import { evaluatePromotions, redeemGiftCard } from "@/lib/domain/promotionsGiftCards";
import { getParityState } from "@/lib/store/shopifyParityStore";
import { buildPublicSnapshot, getTradeState } from "@/lib/store/tradeStore";

const SaleSchema = z.object({
  registerId: z.string().min(3),
  tenderType: z.enum(["POS_SANDBOX_TENDER", "GIFT_CARD_STORE_CREDIT"]).default("POS_SANDBOX_TENDER"),
  promoCode: z.string().optional(),
  giftCardCode: z.string().optional(),
  lines: z.array(
    z.object({
      sku: z.string().min(2),
      size: z.string().min(1),
      color: z.string().min(1),
      quantity: z.number().int().positive(),
    }),
  ).min(1),
});

export async function GET() {
  const parity = getParityState();
  const registers = parity.posRegisters.map((r) => ({
    ...r,
    zRead: buildPosZReadSummary(r.registerId, r.transactions),
  }));
  return Response.json({ registers });
}

export async function POST(req: Request) {
  return handleTradeRoute(req, "commerce.pos.sale", async () => {
    const { role } = resolveRequestRole(req, "retailer");
    assertRolePermission(role, "pos:operate");
    const parsed = SaleSchema.parse(await req.json());
    const parity = getParityState();
    const state = getTradeState();
    const reg = parity.posRegisters.find((r) => r.registerId === parsed.registerId);
    if (!reg) {
      throw new TradeProblemError("ST-4004", 404, "NOT_FOUND", `POS register "${parsed.registerId}" not found.`);
    }

    const projected = projectInventory(state.variants, state.ledgerEvents);
    const pricedLines = parsed.lines.map((l) => {
      const inv = projected.find((p) => p.sku === l.sku && p.size === l.size && p.color === l.color);
      if (!inv) {
        throw new TradeProblemError("ST-4004", 404, "NOT_FOUND", `SKU ${l.sku} (${l.size} / ${l.color}) not found.`);
      }
      if (inv.available < l.quantity) {
        throw new TradeProblemError("ST-1002", 422, "INSUFFICIENT_AVAILABLE_STOCK", `Only ${inv.available} available for ${l.sku} (${l.size}).`);
      }
      return { ...l, unitPriceEur: inv.msrpExVatEur, unitCostEur: inv.unitLandedCostEur, warehouseBin: inv.warehouseBin };
    });

    const promoEval = evaluatePromotions({
      lines: pricedLines.map((l) => ({ sku: l.sku, quantity: l.quantity, unitPriceEur: l.unitPriceEur })),
      channel: "OUTLET_POS",
      shippingEur: "0.00",
      promoCodes: parsed.promoCode ? [parsed.promoCode] : [],
      rules: parity.promotions,
    });

    const netSubtotal = Money.parse(promoEval.adjustedSubtotalExVatEur);
    const vat = netSubtotal.mulRate("0.18");
    const totalIncVat = netSubtotal.add(vat);
    const orderId = `POS-ORD-${Date.now().toString(36).toUpperCase()}`;
    const ts = nowUtc();

    if (parsed.tenderType === "GIFT_CARD_STORE_CREDIT" && parsed.giftCardCode) {
      const gcIdx = parity.giftCards.findIndex((c) => c.code.toUpperCase() === parsed.giftCardCode!.trim().toUpperCase());
      if (gcIdx === -1) {
        throw new TradeProblemError("ST-3012", 422, "GIFT_CARD_INSUFFICIENT_OR_INACTIVE", `Gift card "${parsed.giftCardCode}" not found.`);
      }
      parity.giftCards[gcIdx] = redeemGiftCard(parity.giftCards[gcIdx], totalIncVat.toFixed2(), orderId, ts);
    }

    let totalUnits = 0;
    let totalCost = Money.zero("EUR");
    for (const l of pricedLines) {
      totalUnits += l.quantity;
      totalCost = totalCost.add(Money.parse(l.unitCostEur).mulInt(l.quantity));
      appendLedgerEvent(state.variants, state.ledgerEvents, {
        idempotencyKey: `pos-sale-${orderId}-${l.sku}-${l.size}`,
        eventType: "ORDER_SHIPPED",
        sku: l.sku,
        size: l.size,
        color: l.color,
        warehouseBin: l.warehouseBin,
        quantityDelta: -l.quantity,
        referenceId: orderId,
        actorRole: role,
        occurredAtUtc: ts,
      });
    }

    const receipt = {
      id: `RCP-${Date.now().toString(36).toUpperCase()}`,
      orderId,
      totalIncVatEur: totalIncVat.toFixed2(),
      vatEur: vat.toFixed2(),
      tenderType: parsed.tenderType,
      itemCount: totalUnits,
      promoCode: parsed.promoCode || null,
      giftCardCode: parsed.giftCardCode || null,
      createdAtUtc: ts,
    };
    reg.transactions.unshift(receipt);

    const journal = postBalancedJournalEntry({
      referenceId: orderId,
      description: `POS sale ${receipt.id} (${reg.registerId}, ${parsed.tenderType})`,
      actorRole: role,
      postedAtUtc: ts,
      lines: [
        { accountCode: parsed.tenderType === "GIFT_CARD_STORE_CREDIT" ? "2300" : "1010", debitEur: totalIncVat.toFixed2(), creditEur: "0.00" },
        { accountCode: "4000", debitEur: "0.00", creditEur: netSubtotal.toFixed2() },
        { accountCode: "2200", debitEur: "0.00", creditEur: vat.toFixed2() },
      ],
    });
    parity.journals.unshift(journal);
    appendAuditEntry(state.auditChain, role, "POS_SALE_COMPLETED", orderId, { registerId: reg.registerId, totalIncVatEur: totalIncVat.toFixed2(), tenderType: parsed.tenderType });

    return {
      ok: true,
      receipt,
      promoEvaluation: promoEval,
      journal,
      zRead: buildPosZReadSummary(reg.registerId, reg.transactions),
      totalCostEur: totalCost.toFixed2(),
      snapshot: buildPublicSnapshot(role),
    };
  });
}
