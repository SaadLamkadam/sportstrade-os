import { createStripeWebhookPostHandler } from "@saas/backbone/next";
import { sportstradeSaas } from "@/lib/saas";

export const POST = createStripeWebhookPostHandler(sportstradeSaas);
