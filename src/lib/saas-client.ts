import { createSaasBrowserClient } from "@saas/backbone/client";

export const sportstradeClient = createSaasBrowserClient({
  appId: "sportstrade-os",
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
});
