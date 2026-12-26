import { beforeEach, describe, expect, it } from "vitest";
import { GET as casesGet, POST as casesPost } from "@/app/api/v1/scenarios/cases/route";
import { getTradeState } from "@/lib/store/tradeStore";
import { apiReq, resetTestWorld } from "../helpers/tddHarness";

describe("Multi-Article Case-Scenario Execution Engine (Zero Fake Layer)", () => {
  beforeEach(() => {
    resetTestWorld();
  });

  it("lists all 8 deterministic multi-article case scenarios", async () => {
    const res = await casesGet();
    expect(res.status).toBe(200);
    const json = (await res.json()) as { count: number; scenarios: Array<{ id: string }> };
    expect(json.count).toBe(8);
  });

  it("executes ALL 8 multi-article case scenarios in dry-run mode without mutating live state", async () => {
    const beforeAuditLen = getTradeState().auditChain.length;
    const beforeFreshLot = getTradeState().lotBatches.find((l) => l.lotNo === "LOT-NUT-2027-FRESH")!.availableQty;

    const res = await casesPost(
      apiReq("/api/v1/scenarios/cases", {
        method: "POST",
        role: "admin",
        body: { scenarioId: "ALL", commitToLiveState: false },
      }),
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      allPassed: boolean;
      totalScenarios: number;
      reports: Array<{
        scenarioId: string;
        invariants: {
          allExpectedGatesFired: boolean;
          fourBucketLedgerConserved: boolean;
          noNegativeAvailable: boolean;
          auditChainValid: boolean;
        };
      }>;
    };
    expect(json.totalScenarios).toBe(8);
    expect(json.allPassed).toBe(true);
    for (const r of json.reports) {
      expect(r.invariants.allExpectedGatesFired, r.scenarioId).toBe(true);
      expect(r.invariants.fourBucketLedgerConserved, r.scenarioId).toBe(true);
      expect(r.invariants.noNegativeAvailable, r.scenarioId).toBe(true);
      expect(r.invariants.auditChainValid, r.scenarioId).toBe(true);
    }

    // Dry-run isolation proof: live state untouched
    expect(getTradeState().auditChain.length).toBe(beforeAuditLen);
    expect(getTradeState().lotBatches.find((l) => l.lotNo === "LOT-NUT-2027-FRESH")!.availableQty).toBe(beforeFreshLot);
  });
});
