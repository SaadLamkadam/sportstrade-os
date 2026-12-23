import { handleTradeRoute } from "@/lib/api/http";
import { buildPublicSnapshot } from "@/lib/store/tradeStore";

export async function GET(req: Request) {
  return handleTradeRoute(req, "state.snapshot", () => buildPublicSnapshot());
}
