import { resolveWriteRole } from "@/lib/auth/session";
import { z } from "zod";
import { handleTradeRoute } from "@/lib/api/http";
import { assertRolePermission, } from "@/lib/auth/rbac";
import { buildSerpentineWave } from "@/lib/domain/wmsReturns";
import { appendAuditEntry } from "@/lib/domain/auditObservabilityFlags";
import { buildPublicSnapshot, getTradeState } from "@/lib/store/tradeStore";

const BodySchema = z.object({
  waveId: z.string().default("WAVE-HF-2026-12A"),
});

export async function POST(req: Request) {
  return handleTradeRoute(req, "wms.wavePick", async () => {
    const { role } = resolveWriteRole(req);
    assertRolePermission(role, "wms:wave");
    const parsed = BodySchema.parse(await req.json());
    const state = getTradeState();
    const wave = buildSerpentineWave(parsed.waveId, state.pickTasks);
    appendAuditEntry(state.auditChain, role, "WMS_WAVE_RELEASED", wave.waveId, {
      totalLines: wave.totalLines,
      travelReductionPct: wave.travelReductionPct,
    });
    return { wave, snapshot: buildPublicSnapshot(role) };
  });
}
