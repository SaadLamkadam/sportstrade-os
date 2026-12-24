import { handleTradeRoute } from "@/lib/api/http";
import { assertRolePermission } from "@/lib/auth/rbac";
import { resolveRequestRole } from "@/lib/auth/session";
import { buildPublicSnapshot, restoreLastCheckpoint } from "@/lib/store/tradeStore";

export async function POST(req: Request) {
  return handleTradeRoute(req, "state.restore", () => {
    const { role } = resolveRequestRole(req, "retailer");
    assertRolePermission(role, "undo:restore");
    const result = restoreLastCheckpoint(role);
    return {
      ok: result.restored,
      restoredLabel: result.label,
      snapshot: buildPublicSnapshot(role),
    };
  });
}
