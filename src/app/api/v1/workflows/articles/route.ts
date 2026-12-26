import { z } from "zod";
import { handleTradeRoute } from "@/lib/api/http";
import { assertRolePermission } from "@/lib/auth/rbac";
import { resolveRequestRole, resolveWriteRole } from "@/lib/auth/session";
import { resolveArticleWorkflowProfile } from "@/lib/domain/articleWorkflows";
import { appendAuditEntry } from "@/lib/domain/auditObservabilityFlags";
import { nowUtc, TradeProblemError } from "@/lib/domain/errors";
import { buildPublicSnapshot, getTradeState } from "@/lib/store/tradeStore";

const QcSchema = z.object({
  action: z.literal("complete_customization_qc"),
  orderId: z.string().min(3),
  customizationSpec: z.string().min(3),
});

const LotSchema = z.object({
  action: z.literal("register_lot_batch"),
  lotNo: z.string().min(3),
  sku: z.string().min(3),
  expiryUtc: z.string().min(10),
  availableQty: z.number().int().positive(),
});

const SerialSchema = z.object({
  action: z.literal("register_serial_units"),
  sku: z.string().min(3),
  serialNumbers: z.array(z.string().min(4)).min(1),
});

const BodySchema = z.discriminatedUnion("action", [QcSchema, LotSchema, SerialSchema]);

export async function GET(req: Request) {
  const { role } = resolveRequestRole(req, "retailer");
  const s = getTradeState();
  const articles = s.variants.map((v) => ({
    sku: v.sku,
    title: v.title,
    category: v.category,
    hsCode: v.hsCode,
    size: v.size,
    color: v.color,
    warehouseBin: v.warehouseBin,
    workflow: resolveArticleWorkflowProfile({
      sku: v.sku,
      category: v.category,
      hsCode: v.hsCode,
      workflowType: v.workflowType,
    }),
  }));

  return Response.json({
    ok: true,
    role,
    totalArticles: articles.length,
    articles,
    serialUnits: s.serialUnits,
    lotBatches: s.lotBatches,
  });
}

export async function POST(req: Request) {
  return handleTradeRoute(req, "workflows.articles", async () => {
    const { role } = resolveWriteRole(req);
    const parsed = BodySchema.parse(await req.json());
    const s = getTradeState();
    const ts = nowUtc();

    if (parsed.action === "complete_customization_qc") {
      assertRolePermission(role, "orders:fulfill");
      const order = s.orders.find((o) => o.id === parsed.orderId);
      if (!order) {
        throw new TradeProblemError("ST-4004", 404, "ORDER_NOT_FOUND", `Order ${parsed.orderId} not found.`);
      }
      order.customizationSpec = parsed.customizationSpec.trim();
      order.customizationQcPassed = true;
      appendAuditEntry(s.auditChain, role, "CUSTOMIZATION_QC_PASSED", order.id, {
        spec: order.customizationSpec,
      }, ts);
      return { ok: true, orderId: order.id, customizationQcPassed: true, snapshot: buildPublicSnapshot(role) };
    }

    if (parsed.action === "register_lot_batch") {
      assertRolePermission(role, "inventory:write");
      if (s.lotBatches.some((l) => l.lotNo === parsed.lotNo)) {
        throw new TradeProblemError("ST-4008", 409, "DUPLICATE_ENTITY", `Lot ${parsed.lotNo} already exists.`);
      }
      const lot = {
        lotNo: parsed.lotNo,
        sku: parsed.sku,
        expiryUtc: parsed.expiryUtc,
        availableQty: parsed.availableQty,
        receivedAtUtc: ts,
      };
      s.lotBatches.push(lot);
      appendAuditEntry(s.auditChain, role, "LOT_BATCH_REGISTERED", lot.lotNo, { sku: lot.sku, qty: lot.availableQty }, ts);
      return { ok: true, lot, snapshot: buildPublicSnapshot(role) };
    }

    assertRolePermission(role, "inventory:write");
    const added: string[] = [];
    for (const raw of parsed.serialNumbers) {
      const sn = raw.trim().toUpperCase();
      if (s.serialUnits.some((u) => u.serialNumber === sn)) {
        throw new TradeProblemError("ST-4008", 409, "DUPLICATE_ENTITY", `Serial ${sn} already exists.`);
      }
      s.serialUnits.push({ serialNumber: sn, sku: parsed.sku, status: "IN_STOCK", orderId: null, registeredAtUtc: ts });
      added.push(sn);
    }
    appendAuditEntry(s.auditChain, role, "SERIAL_UNITS_REGISTERED", parsed.sku, { count: added.length }, ts);
    return { ok: true, added, snapshot: buildPublicSnapshot(role) };
  });
}
