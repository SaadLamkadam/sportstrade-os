import { handleTradeRoute } from "@/lib/api/http";
import { clearIdempotencyCache } from "@/lib/api/idempotency";
import { resolveRequestRole } from "@/lib/auth/session";
import { getErgonomicsExtensions, resetErgonomicsExtensions } from "@/lib/store/ergonomicsOperations";
import { buildPublicSnapshot } from "@/lib/store/tradeStore";

export async function POST(req: Request) {
  return handleTradeRoute(req, "state.reset", () => {
    const { role } = resolveRequestRole(req, "retailer");
    resetErgonomicsExtensions();
    clearIdempotencyCache();
    const g = globalThis as unknown as { __sportstradeState?: unknown; __sportstradeUndoStack?: unknown };
    g.__sportstradeState = undefined;
    g.__sportstradeUndoStack = [];
    return {
      ok: true,
      stateVersion: getErgonomicsExtensions().stateVersion,
      snapshot: buildPublicSnapshot(role),
    };
  });
}
