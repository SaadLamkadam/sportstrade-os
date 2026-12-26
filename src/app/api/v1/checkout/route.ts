import { NextRequest, NextResponse } from "next/server";
import { resolveShippingAndTax } from "@/lib/domain/shippingTax";
import { getPersistenceStore } from "@/lib/store/store";
import { assertIdempotencyKeyHeader } from "@/lib/api/idempotency";
import { assertPayloadSize, assertWriteRateLimit } from "@/lib/api/rateLimit";
import { Money } from "@/lib/domain/money";

export async function POST(req: NextRequest) {
  try {
    assertPayloadSize(req);
    await assertWriteRateLimit(req, "checkout");
    assertIdempotencyKeyHeader(req);

    const body = (await req.json()) as {
      shopSlug?: string;
      customerEmail?: string;
      destinationCountryIso?: string;
      isB2b?: boolean;
      validEuVatNumber?: string;
      paymentMethod?: "STRIPE" | "SEPA_BANK_TRANSFER";
      subtotalExVatEur?: string;
      weightKg?: number;
      cbm?: number;
    };

    const paymentMethod = body.paymentMethod ?? "SEPA_BANK_TRANSFER";

    // Honesty Law: never simulate Stripe payment success.
    if (paymentMethod === "STRIPE" && !process.env.STRIPE_SECRET_KEY) {
      return NextResponse.json(
        {
          type: "https://sportstrade.example/problems/ST-5003",
          code: "ST-5003",
          title: "BILLING_NOT_CONFIGURED",
          status: 503,
          detail: "Stripe is not configured in this environment. Order was not marked PAID.",
        },
        { status: 503 },
      );
    }

    const subtotal = Money.parse(body.subtotalExVatEur ?? "0.00");
    if (subtotal.units <= 0n) {
      return NextResponse.json(
        {
          type: "https://sportstrade.example/problems/ST-1001",
          code: "ST-1001",
          title: "INVALID_SUBTOTAL",
          status: 422,
          detail: "Order subtotal must be greater than zero.",
        },
        { status: 422 },
      );
    }

    const quote = resolveShippingAndTax({
      destinationCountryIso: body.destinationCountryIso ?? "MT",
      weightKg: Number(body.weightKg ?? 1.5),
      cbm: Number(body.cbm ?? 0.02),
      subtotalExVatEur: subtotal.toFixed2(),
      isB2b: Boolean(body.isB2b),
      validEuVatNumber: body.validEuVatNumber,
    });

    const orderRef = `ORD-${Date.now().toString(36).toUpperCase()}`;
    const store = getPersistenceStore();
    await store.enqueueEmail({
      tenantId: "valletta-imports",
      template: "ORDER_CONFIRMATION",
      recipient: body.customerEmail ?? "buyer@example.com",
      subject: `Order ${orderRef} received (PENDING_PAYMENT)`,
      payloadJson: { orderRef, totalEur: quote.totalEur, paymentMethod },
    });

    return NextResponse.json(
      {
        ok: true,
        orderRef,
        status: "PENDING_PAYMENT",
        paymentMethod,
        persistenceMode: store.mode,
        quote,
      },
      { status: 201 },
    );
  } catch (err) {
    const status = typeof err === "object" && err && "status" in err ? Number((err as { status: number }).status) : 500;
    const code = typeof err === "object" && err && "code" in err ? String((err as { code: string }).code) : "ST-5000";
    const message = err instanceof Error ? err.message : "Checkout error";
    return NextResponse.json({ code, status, detail: message }, { status });
  }
}
