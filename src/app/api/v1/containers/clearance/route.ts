import { resolveWriteRole } from "@/lib/auth/session";
import { z } from "zod";
import { handleTradeRoute } from "@/lib/api/http";
import { assertRolePermission, } from "@/lib/auth/rbac";
import { verifyCustomsClearanceGate } from "@/lib/domain/containerCustoms";
import { appendAuditEntry } from "@/lib/domain/auditObservabilityFlags";
import { TradeProblemError } from "@/lib/domain/errors";
import { buildPublicSnapshot, getTradeState } from "@/lib/store/tradeStore";

const BodySchema = z.object({
  containerNo: z.string().min(4),
  verifyMissingDocs: z.boolean().default(false),
});

export async function POST(req: Request) {
  return handleTradeRoute(req, "containers.clearance", async () => {
    const { role } = resolveWriteRole(req);
    assertRolePermission(role, "containers:clear");
    const parsed = BodySchema.parse(await req.json());
    const state = getTradeState();
    const container = state.containers.find((c) => c.containerNo === parsed.containerNo);
    if (!container) {
      throw new TradeProblemError("ST-4004", 404, "NOT_FOUND", `Container ${parsed.containerNo} not found.`);
    }
    if (parsed.verifyMissingDocs) {
      for (const doc of container.documents) {
        if (!doc.verified) {
          doc.verified = true;
          doc.reference = `${doc.code}-VERIFIED-MT`;
        }
      }
      appendAuditEntry(state.auditChain, role, "CUSTOMS_DOCS_VERIFIED", container.containerNo, {
        docsVerified: container.documents.length,
      });
    }
    verifyCustomsClearanceGate(container);
    container.customsCleared = true;
    appendAuditEntry(state.auditChain, role, "CONTAINER_CUSTOMS_CLEARED", container.containerNo, {
      port: "MTMAR",
    });
    return { cleared: true, containerNo: container.containerNo, snapshot: buildPublicSnapshot(role) };
  });
}
