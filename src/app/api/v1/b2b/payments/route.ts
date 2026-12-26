import { z } from "zod";
import { handleTradeRoute } from "@/lib/api/http";
import { assertRolePermission } from "@/lib/auth/rbac";
import { resolveRequestRole } from "@/lib/auth/session";
import { getErgonomicsExtensions, recordSepaArPayment } from "@/lib/store/ergonomicsOperations";
import { buildPublicSnapshot } from "@/lib/store/tradeStore";

const BodySchema = z.object({
  accountCode: z.string().min(3),
  amountEur: z.string().min(1),
  sepaReference: z.string().min(3),
  expectedVersion: z.number().int().optional(),
});

export async function GET() {
  return Response.json({ arPayments: getErgonomicsExtensions().arPayments });
}

export async function POST(req: Request) {
  return handleTradeRoute(req, "b2b.sepaPayment", async () => {
    const { role } = resolveRequestRole(req, "retailer");
    assertRolePermission(role, "b2b:approve-override");
    const parsed = BodySchema.parse(await req.json());
    const payment = recordSepaArPayment(role, parsed);
    return {
      ok: true,
      payment,
      arPayments: getErgonomicsExtensions().arPayments,
      snapshot: buildPublicSnapshot(role),
    };
  });
}
