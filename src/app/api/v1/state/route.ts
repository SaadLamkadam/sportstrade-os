import { handleTradeRoute } from "@/lib/api/http";
import { resolveRequestRole } from "@/lib/auth/session";
import { buildPublicSnapshot } from "@/lib/store/tradeStore";

export async function GET(req: Request) {
  return handleTradeRoute(req, "state.snapshot", () => {
    const { role } = resolveRequestRole(req, "admin");
    return buildPublicSnapshot(role);
  });
}
