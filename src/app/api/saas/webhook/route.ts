import { NextResponse } from "next/server";
import { createStripeWebhookPostHandler } from "@saas/backbone/next";
import { sportstradeSaas } from "@/lib/saas";

const innerPost = createStripeWebhookPostHandler(sportstradeSaas);

export async function POST(request: Request): Promise<Response> {
  if (!process.env.STRIPE_WEBHOOK_SECRET?.trim()) {
    return NextResponse.json(
      {
        type: "https://sportstrade-os.example/errors/st-5003",
        title: "BILLING_NOT_CONFIGURED",
        status: 503,
        code: "ST-5003",
        detail: "Stripe webhook secret is not configured. Refusing to process payment events.",
      },
      {
        status: 503,
        headers: { "Content-Type": "application/problem+json" },
      },
    );
  }
  return innerPost(request);
}
