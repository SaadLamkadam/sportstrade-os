import { handleTradeRoute } from "@/lib/api/http";
import { verifyAuditChain } from "@/lib/domain/auditObservabilityFlags";
import { getTradeState } from "@/lib/store/tradeStore";

export async function GET(req: Request) {
  return handleTradeRoute(req, "audit.verify", () => {
    const state = getTradeState();
    const verification = verifyAuditChain(state.auditChain);
    return { verification, headEntries: state.auditChain.slice(-5).reverse() };
  });
}
