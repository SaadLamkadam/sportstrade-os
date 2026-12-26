import { resolveWriteRole } from "@/lib/auth/session";
import { z } from "zod";
import { handleTradeRoute } from "@/lib/api/http";
import { assertRolePermission, } from "@/lib/auth/rbac";
import { screenB2CCheckout } from "@/lib/domain/b2cFraud";
import { appendAuditEntry } from "@/lib/domain/auditObservabilityFlags";
import { buildPublicSnapshot, getTradeState } from "@/lib/store/tradeStore";

const BodySchema = z.object({
  preset: z.enum(["normal", "size-sweep-risk"]).default("normal"),
});

export async function POST(req: Request) {
  return handleTradeRoute(req, "b2c.fraudScreen", async () => {
    const { role } = resolveWriteRole(req);
    assertRolePermission(role, "b2c:fraud-screen");
    const parsed = BodySchema.parse(await req.json());
    const state = getTradeState();
    const shieldOn = state.flags.find((f) => f.key === "b2c_size_sweep_fraud_shield")?.enabled ?? true;
    const input =
      parsed.preset === "normal"
        ? {
            orderId: "B2C-MT-8821",
            amountEur: 149.0,
            ipCountry: "MT",
            shippingCountry: "MT",
            cardBinCountry: "MT",
            attemptsLastHour: 1,
            distinctSizesInCart: 1,
            isFreightForwarder: false,
            priorChargebackMatch: false,
            threeDsAuthenticated: true,
          }
        : {
            orderId: "B2C-RISK-9940",
            amountEur: 1192.0,
            ipCountry: "NG",
            shippingCountry: "IT",
            cardBinCountry: "US",
            attemptsLastHour: 4,
            distinctSizesInCart: 6,
            isFreightForwarder: true,
            priorChargebackMatch: false,
            threeDsAuthenticated: false,
          };
    const result = screenB2CCheckout(input, shieldOn);
    if (result.decision === "BLOCK_HOLD") {
      state.metrics.fraudBlocks += 1;
    }
    appendAuditEntry(state.auditChain, role, `B2C_FRAUD_${result.decision}`, result.orderId, {
      riskScore: result.riskScore,
      reasons: result.reasons,
    });
    return { result, snapshot: buildPublicSnapshot(role) };
  });
}
