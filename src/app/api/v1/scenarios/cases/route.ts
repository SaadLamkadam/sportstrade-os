import { z } from "zod";
import { handleTradeRoute } from "@/lib/api/http";
import { assertRolePermission } from "@/lib/auth/rbac";
import { resolveWriteRole } from "@/lib/auth/session";
import { CASE_SCENARIO_CATALOG, executeCaseScenario } from "@/lib/domain/caseScenarioEngine";
import { getTradeState, pushUndoCheckpoint } from "@/lib/store/tradeStore";

const BodySchema = z.object({
  scenarioId: z.string().default("ALL"),
  commitToLiveState: z.boolean().default(false),
});

export async function GET() {
  return Response.json({
    ok: true,
    count: CASE_SCENARIO_CATALOG.length,
    scenarios: CASE_SCENARIO_CATALOG,
  });
}

export async function POST(req: Request) {
  return handleTradeRoute(req, "scenarios.cases", async () => {
    const { role } = resolveWriteRole(req);
    const parsed = BodySchema.parse(await req.json());
    const s = getTradeState();

    if (parsed.commitToLiveState) {
      assertRolePermission(role, "orders:fulfill");
      pushUndoCheckpoint(`Case scenario ${parsed.scenarioId}`);
    }

    if (parsed.scenarioId === "ALL") {
      const reports = CASE_SCENARIO_CATALOG.map((c) => executeCaseScenario(s, c.id, false));
      return {
        ok: true,
        mode: "DRY_RUN_ALL",
        totalScenarios: reports.length,
        allPassed: reports.every((r) => r.invariants.allExpectedGatesFired && r.invariants.fourBucketLedgerConserved),
        reports,
      };
    }

    const report = executeCaseScenario(s, parsed.scenarioId, parsed.commitToLiveState);
    return {
      ok: true,
      mode: parsed.commitToLiveState ? "COMMITTED_LIVE" : "DRY_RUN_CLONED",
      report,
    };
  });
}
