import { z } from "zod";
import { handleTradeRoute } from "@/lib/api/http";
import { assertRolePermission } from "@/lib/auth/rbac";
import { resolveRequestRole } from "@/lib/auth/session";
import { appendAuditEntry } from "@/lib/domain/auditObservabilityFlags";
import { nowUtc } from "@/lib/domain/errors";
import { buildPublicSnapshot, getTradeState } from "@/lib/store/tradeStore";

const BodySchema = z.object({
  supplierCode: z.string().default("SUP-CN-01"),
  sku: z.string().min(3),
  color: z.string().default("Harbor Teal"),
  unitFobEur: z.string().default("38.89"),
  lines: z.array(
    z.object({
      size: z.string().min(1),
      quantity: z.number().int().positive(),
    }),
  ),
});

export async function POST(req: Request) {
  return handleTradeRoute(req, "purchasing.createPo", async () => {
    const { role } = resolveRequestRole(req, "retailer");
    assertRolePermission(role, "purchasing:manage");
    const parsed = BodySchema.parse(await req.json());
    const s = getTradeState();
    const poId = `PO-MT-2026-${104 + s.purchaseOrders.length}`;
    const totalFob = parsed.lines.reduce((sum, l) => sum + l.quantity * Number(parsed.unitFobEur), 0);
    const po = {
      id: poId,
      supplierCode: parsed.supplierCode,
      containerNo: null,
      dockDoor: "DOCK-HF-02",
      status: "ISSUED" as const,
      lines: parsed.lines.map((l) => ({
        sku: parsed.sku,
        size: l.size,
        color: parsed.color,
        quantity: l.quantity,
        unitFobEur: parsed.unitFobEur,
      })),
      totalFobEur: totalFob.toFixed(2),
      createdAtUtc: nowUtc(),
    };
    s.purchaseOrders.unshift(po);
    appendAuditEntry(s.auditChain, role, "DRAFT_PO_CREATED", po.id, {
      sku: parsed.sku,
      totalFobEur: po.totalFobEur,
    });
    return { ok: true, po, snapshot: buildPublicSnapshot(role) };
  });
}
