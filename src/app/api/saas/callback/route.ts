import { createAuthCallbackGetHandler } from "@saas/backbone/next";
import { sportstradeSaas } from "@/lib/saas";

export const GET = createAuthCallbackGetHandler(sportstradeSaas);
