import { NextRequest, NextResponse } from "next/server";
import { getPersistenceStore, type StoredCartLine } from "@/lib/store/store";
import { getTradeState } from "@/lib/store/tradeStore";
import { assertPayloadSize, assertWriteRateLimit } from "@/lib/api/rateLimit";
import { Money } from "@/lib/domain/money";

const PRICE_LIST_DISCOUNT_PCT: Record<"RETAIL" | "CLUB" | "OUTLET", number> = {
  RETAIL: 0,
  CLUB: 12,
  OUTLET: 25,
};

function computeCartTotals(shopSlug: string, priceList: "RETAIL" | "CLUB" | "OUTLET", lines: StoredCartLine[]) {
  const s = getTradeState();
  const shop = s.shops.find((sh) => sh.slug === shopSlug) ?? s.shops[0];
  const discountPct = Math.max(shop?.discountPct ?? 0, PRICE_LIST_DISCOUNT_PCT[priceList] ?? 0);
  const multiplier = (1 - discountPct / 100).toFixed(4);

  const pricedLines = lines.map((line) => {
    const variant = s.variants.find(
      (v) =>
        v.sku.toLowerCase() === line.sku.toLowerCase() &&
        v.size.toLowerCase() === line.size.toLowerCase() &&
        v.color.toLowerCase() === line.color.toLowerCase(),
    );
    const msrp = Money.parse(variant?.msrpExVatEur ?? "0.00");
    const unitPrice = msrp.mulRate(multiplier);
    const lineSubtotal = unitPrice.mulInt(Math.max(0, Math.floor(line.quantity)));
    return {
      sku: line.sku,
      size: line.size,
      color: line.color,
      title: variant?.title ?? line.sku,
      quantity: Math.max(0, Math.floor(line.quantity)),
      unitPriceExVatEur: unitPrice.toFixed2(),
      lineSubtotalExVatEur: lineSubtotal.toFixed2(),
    };
  });

  const subtotal = pricedLines.reduce((acc, l) => acc.add(Money.parse(l.lineSubtotalExVatEur)), Money.zero());
  return {
    discountPct,
    pricedLines,
    subtotalExVatEur: subtotal.toFixed2(),
    totalUnits: pricedLines.reduce((sum, l) => sum + l.quantity, 0),
  };
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const sessionKey = searchParams.get("sessionKey") ?? "guest";
  const shopSlug = searchParams.get("shopSlug") ?? "malta-athletics";
  const store = getPersistenceStore();
  const cart = await store.getCart("valletta-imports", sessionKey, shopSlug);
  const priceList = cart?.priceList ?? "RETAIL";
  const lines = cart?.lines ?? [];
  const totals = computeCartTotals(shopSlug, priceList, lines);

  return NextResponse.json({
    ok: true,
    persistenceMode: store.mode,
    sessionKey,
    shopSlug,
    priceList,
    ...totals,
  });
}

export async function POST(req: NextRequest) {
  try {
    assertPayloadSize(req);
    await assertWriteRateLimit(req, "cart_upsert");

    const body = (await req.json()) as {
      sessionKey?: string;
      mergeGuestSessionKey?: string;
      shopSlug?: string;
      priceList?: "RETAIL" | "CLUB" | "OUTLET";
      lines?: StoredCartLine[];
    };

    const sessionKey = String(body.sessionKey ?? "guest").trim();
    const shopSlug = String(body.shopSlug ?? "malta-athletics").trim();
    const priceList = body.priceList === "CLUB" || body.priceList === "OUTLET" ? body.priceList : "RETAIL";
    const store = getPersistenceStore();

    const merged = new Map<string, StoredCartLine>();
    if (body.mergeGuestSessionKey) {
      const guestCart = await store.getCart("valletta-imports", body.mergeGuestSessionKey, shopSlug);
      for (const l of guestCart?.lines ?? []) {
        const key = `${l.sku}|${l.size}|${l.color}`;
        merged.set(key, { ...l });
      }
      await store.deleteCart("valletta-imports", body.mergeGuestSessionKey, shopSlug);
    }

    const incoming = Array.isArray(body.lines) ? body.lines : [];
    for (const l of incoming) {
      const qty = Math.floor(Number(l.quantity));
      if (!Number.isInteger(qty) || qty < 0) {
        return NextResponse.json(
          { code: "ST-1001", status: 422, detail: "Cart line quantity must be a whole non-negative integer." },
          { status: 422 },
        );
      }
      const key = `${l.sku}|${l.size}|${l.color}`;
      if (qty === 0) {
        merged.delete(key);
      } else {
        const existing = merged.get(key);
        merged.set(key, {
          sku: l.sku,
          size: l.size,
          color: l.color,
          quantity: body.mergeGuestSessionKey && existing ? existing.quantity + qty : qty,
        });
      }
    }

    const finalLines = [...merged.values()];
    await store.saveCart({
      tenantId: "valletta-imports",
      sessionKey,
      shopSlug,
      priceList,
      lines: finalLines,
      updatedAtUtc: new Date().toISOString(),
    });

    const totals = computeCartTotals(shopSlug, priceList, finalLines);
    return NextResponse.json({
      ok: true,
      persistenceMode: store.mode,
      sessionKey,
      shopSlug,
      priceList,
      ...totals,
    });
  } catch (err) {
    const status = typeof err === "object" && err && "status" in err ? Number((err as { status: number }).status) : 500;
    const code = typeof err === "object" && err && "code" in err ? String((err as { code: string }).code) : "ST-5000";
    return NextResponse.json({ code, status, detail: err instanceof Error ? err.message : "Cart error" }, { status });
  }
}

export async function DELETE(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const sessionKey = searchParams.get("sessionKey") ?? "guest";
  const shopSlug = searchParams.get("shopSlug") ?? "malta-athletics";
  const store = getPersistenceStore();
  await store.deleteCart("valletta-imports", sessionKey, shopSlug);
  return NextResponse.json({ ok: true, persistenceMode: store.mode, sessionKey, shopSlug, totalUnits: 0 });
}
