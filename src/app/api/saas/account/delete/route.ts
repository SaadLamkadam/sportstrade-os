import { createZombieSafeDeletePostHandler } from "@saas/backbone/next";
import { sportstradeSaas } from "@/lib/saas";

export const POST = createZombieSafeDeletePostHandler(sportstradeSaas);
