import { z } from "zod";
import { handleTradeRoute } from "@/lib/api/http";
import { calculateLandedCost } from "@/lib/domain/landedCost";

const BodySchema = z.object({
  scenario: z.enum(["BASE_EUR_USD_108", "USD_SPIKE_100", "EUR_STRONG_115"]).default("BASE_EUR_USD_108"),
  hasFtaCertificate: z.boolean().default(false),
  oceanFreightEur: z.string().default("3850.00"),
  maltaPortThcEur: z.string().default("640.00"),
  localHaulageHalFarEur: z.string().default("420.00"),
  marineInsuranceRate: z.string().default("0.0065"),
});

export async function POST(req: Request) {
  return handleTradeRoute(req, "landedCost.calculate", async () => {
    const parsed = BodySchema.parse(await req.json());
    const result = calculateLandedCost({
      scenario: parsed.scenario,
      oceanFreightEur: parsed.oceanFreightEur,
      marineInsuranceRate: parsed.marineInsuranceRate,
      maltaPortThcEur: parsed.maltaPortThcEur,
      localHaulageHalFarEur: parsed.localHaulageHalFarEur,
      lines: [
        { sku: "RUN-CARB-01", hsCode: "6404.11.00", quantity: 400, unitFobUsd: "42.00", cbmPerUnit: 0.011, hasFtaCertificate: parsed.hasFtaCertificate },
        { sku: "PAD-PRO-09", hsCode: "9506.51.00", quantity: 220, unitFobUsd: "54.00", cbmPerUnit: 0.015, hasFtaCertificate: parsed.hasFtaCertificate },
        { sku: "FBL-MTC-05", hsCode: "9506.62.00", quantity: 600, unitFobUsd: "9.80", cbmPerUnit: 0.009, hasFtaCertificate: parsed.hasFtaCertificate },
      ],
    });
    return { result };
  });
}
