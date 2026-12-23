import { createSaasSessionProxy } from "@saas/backbone/next";

export const proxy = createSaasSessionProxy(process.env);

export const config = {
  matcher: ["/account/:path*", "/api/saas/:path*"],
};
