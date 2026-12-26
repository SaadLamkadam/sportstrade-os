import { z } from "zod";
import { handleTradeRoute } from "@/lib/api/http";
import { assertRolePermission } from "@/lib/auth/rbac";
import { resolveRequestRole } from "@/lib/auth/session";
import { getErgonomicsExtensions, receiveBlindContainerGrn } from "@/lib/store/ergonomicsOperations";
import { buildPublicSnapshot } from "@/lib/store/tradeStore";

const BodySchema = z.object({
  poId: z.string().min(3),
  containerNo: z.string().default("MSCU8492014 [SYNTH]"),
  hasFtaCertificate: z.boolean().default(false),
  fxScenario: z.enum(["BASE_EUR_USD_108", "USD_SPIKE_100", "EUR_STRONG_115"]).default("BASE_EUR_USD_108"),
  expectedVersion: z.number().int().optional(),
  countedLines: z.array(
    z.object({
      sku: z.string().min(2),
      size: z.string().min(1),
      color: z.string().min(1),
      countedGoodQty: z.number().int().min(0),
      damagedQty: z.number().int().min(0).default(0),
    }),
  ),
});

export async function GET() {
  return Response.json({ grnReceipts: getErgonomicsExtensions().grnReceipts });
}

export async function POST(req: Request) {
  return handleTradeRoute(req, "imports.grn", async () => {
    const { role } = resolveRequestRole(req, "retailer");
    assertRolePermission(role, "purchasing:manage");
    const parsed = BodySchema.parse(await req.json());
    const receipt = receiveBlindContainerGrn(role, parsed);
    return {
      ok: true,
      receipt,
      grnReceipts: getErgonomicsExtensions().grnReceipts,
      snapshot: buildPublicSnapshot(role),
    };
  });
}
