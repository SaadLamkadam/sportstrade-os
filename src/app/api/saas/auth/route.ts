import { createAuthGuardPostHandler } from "@saas/backbone/next";
import { sportstradeSaas } from "@/lib/saas";

export const POST = createAuthGuardPostHandler(sportstradeSaas);
