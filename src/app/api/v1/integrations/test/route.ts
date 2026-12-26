import { z } from "zod";
import { handleTradeRoute } from "@/lib/api/http";
import { resolveRequestRole } from "@/lib/auth/session";
import { assertRolePermission } from "@/lib/auth/rbac";
import { parseBulkSkuCsv } from "@/lib/oss/csvImportExport";
import {
  generateEdi810FromOrder,
  generateEdi850FromPo,
  generateEdi856FromContainer,
  parseEdiInterchange,
} from "@/lib/oss/ediX12";
import { signWebhookPayload, verifyWebhookSignature } from "@/lib/oss/webhookHmac";
import { upsertSizeMatrixBatch } from "@/lib/store/ergonomicsOperations";
import { buildPublicSnapshot, getTradeState } from "@/lib/store/tradeStore";

const BodySchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("edi"),
    docType: z.enum(["850", "856", "810"]),
  }),
  z.object({
    action: z.literal("webhook"),
    orderId: z.string().default("OMN-2026-404"),
    secret: z.string().default("demo-webhook-secret"),
  }),
  z.object({
    action: z.literal("csv_dry_run"),
    csvText: z.string().min(1),
  }),
  z.object({
    action: z.literal("csv_commit"),
    csvText: z.string().min(1),
  }),
]);

export async function POST(req: Request) {
  return handleTradeRoute(req, "integrations.test", async () => {
    const parsed = BodySchema.parse(await req.json());
    const s = getTradeState();

    if (parsed.action === "edi") {
      let raw = "";
      if (parsed.docType === "850") {
        const po = s.purchaseOrders[0];
        raw = generateEdi850FromPo(
          po?.id ?? "PO-MT-2026-101",
          po?.supplierCode ?? "SUP-CN-01",
          (po?.lines ?? [{ sku: "RUN-CARB-01", quantity: 60, unitFobEur: "38.89" }]).map((l) => ({
            sku: l.sku,
            quantity: l.quantity,
            unitPriceEur: l.unitFobEur,
          })),
        );
      } else if (parsed.docType === "856") {
        const cnt = s.containers[0];
        raw = generateEdi856FromContainer(cnt?.containerNo ?? "MSCU8492014", cnt?.originPort ?? "CNXMN", "053500420000004041");
      } else {
        const ord = s.orders[0];
        raw = generateEdi810FromOrder(ord?.id ?? "OMN-2026-404", ord?.invoiceNo ?? "INV-MT-2026-1001", ord?.totalIncVatEur ?? "131.87");
      }
      const parsedEdi = parseEdiInterchange(raw);
      return { ok: true, docType: parsed.docType, raw, parsed: parsedEdi };
    }

    if (parsed.action === "webhook") {
      const payload = JSON.stringify({ event: "order.paid", orderId: parsed.orderId, ts: new Date().toISOString() });
      const signature = signWebhookPayload(payload, parsed.secret);
      const validOk = verifyWebhookSignature(payload, signature, parsed.secret);
      const tamperRejected = !verifyWebhookSignature(`${payload} `, signature, parsed.secret);
      return { ok: true, payload, signature, validOk, tamperRejected };
    }

    const csvResult = parseBulkSkuCsv(parsed.csvText);
    if (parsed.action === "csv_dry_run") {
      return { ok: true, ...csvResult };
    }

    const { role } = resolveRequestRole(req, "retailer");
    assertRolePermission(role, "inventory:write");
    for (const row of csvResult.validRows) {
      upsertSizeMatrixBatch(role, {
        sku: row.sku,
        title: row.title,
        category: row.category,
        color: row.color,
        warehouseBinPrefix: row.warehouseBin,
        abcZone: "B",
        msrpExVatEur: row.msrpExVatEur,
        unitLandedCostEur: row.unitLandedCostEur,
        locationId: row.locationId,
        sizeQuantities: [{ size: row.size, quantity: row.onHand }],
      });
    }
    return {
      ok: true,
      committedCount: csvResult.validRows.length,
      rejectedCount: csvResult.errors.length,
      errors: csvResult.errors,
      snapshot: buildPublicSnapshot(role),
    };
  });
}
