import { createMeGetHandler } from "@saas/backbone/next";
import { sportstradeSaas } from "@/lib/saas";

export const GET = createMeGetHandler(sportstradeSaas);
