import { handleTradeRoute } from "@/lib/api/http";
import { getTradeState } from "@/lib/store/tradeStore";

export async function GET(req: Request) {
  return handleTradeRoute(req, "observability.metrics", () => {
    const state = getTradeState();
    return {
      metrics: state.metrics,
      recentSpans: state.traceSpans.slice(-15).reverse(),
      auditLength: state.auditChain.length,
    };
  });
}
