import { resolveWriteRole } from "@/lib/auth/session";
import { z } from "zod";
import { handleTradeRoute } from "@/lib/api/http";
import { assertRolePermission, } from "@/lib/auth/rbac";
import { optimizeReplenishment } from "@/lib/domain/forecastReplenishment";

const BodySchema = z.object({
  category: z.enum(["Footwear", "Padel", "Triathlon", "Football"]).default("Footwear"),
  monthIndex0to11: z.number().int().min(0).max(11).default(8),
  serviceLevelZ: z.number().default(1.65),
  currentAvailable: z.number().int().min(0).default(140),
  inTransit: z.number().int().min(0).default(80),
});

export async function POST(req: Request) {
  return handleTradeRoute(req, "replenishment.optimize", async () => {
    const { role } = resolveWriteRole(req);
    assertRolePermission(role, "replenishment:optimize");
    const parsed = BodySchema.parse(await req.json());
    const result = optimizeReplenishment({
      sku: parsed.category === "Footwear" ? "RUN-CARB-01" : parsed.category === "Padel" ? "PAD-PRO-09" : parsed.category === "Triathlon" ? "TRI-WET-04" : "FBL-MTC-05",
      category: parsed.category,
      monthIndex0to11: parsed.monthIndex0to11,
      baseWeeklyDemandUnits: 85,
      dailyDemandStdDev: 4.5,
      leadTimeDays: 44,
      leadTimeStdDays: 5.0,
      serviceLevelZ: parsed.serviceLevelZ,
      currentAvailable: parsed.currentAvailable,
      inTransit: parsed.inTransit,
      moq: 300,
      cartonPackMultiple: 24,
      cbmPerUnit: 0.011,
    });
    return { result };
  });
}
