import { z } from "zod";
import { handleTradeRoute } from "@/lib/api/http";
import { assertRolePermission } from "@/lib/auth/rbac";
import { resolveRequestRole } from "@/lib/auth/session";
import { appendAuditEntry } from "@/lib/domain/auditObservabilityFlags";
import { TradeProblemError } from "@/lib/domain/errors";
import { buildPublicSnapshot, getTradeState } from "@/lib/store/tradeStore";

const BodySchema = z.object({
  orderId: z.string().min(3),
  sku: z.string().min(2),
});

export async function POST(req: Request) {
  return handleTradeRoute(req, "wms.pickScan", async () => {
    const { role } = resolveRequestRole(req, "retailer");
    assertRolePermission(role, "wms:pick-pack");
    const parsed = BodySchema.parse(await req.json());
    const s = getTradeState();
    const idx = s.pickTasks.findIndex((p) => p.orderId === parsed.orderId && p.sku === parsed.sku);
    if (idx < 0) {
      throw new TradeProblemError("ST-4004", 404, "PICK_TASK_NOT_FOUND", `Pick task ${parsed.orderId} / ${parsed.sku} not found.`);
    }
    const [picked] = s.pickTasks.splice(idx, 1);
    const linkedOrder = s.orders.find((o) => o.id === picked.orderId);
    if (linkedOrder) {
      const key = `${picked.sku}|${picked.size}|${picked.color}`;
      const existing = new Set(linkedOrder.pickedLineKeys ?? []);
      existing.add(key);
      linkedOrder.pickedLineKeys = Array.from(existing);
    }
    appendAuditEntry(s.auditChain, role, "WMS_PICK_SCANNED", `${picked.orderId}-${picked.sku}`, {
      bin: picked.warehouseBin,
      qty: picked.qty,
    });
    return { ok: true, picked, remainingPicks: s.pickTasks.length, snapshot: buildPublicSnapshot(role) };
  });
}
