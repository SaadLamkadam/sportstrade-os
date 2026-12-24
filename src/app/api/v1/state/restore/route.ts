import { NextRequest, NextResponse } from "next/server";
import { buildPublicSnapshot, restoreLastCheckpoint } from "@/lib/store/tradeStore";

export async function POST(req: NextRequest) {
  const role = req.headers.get("x-trade-role") || "admin";
  const result = restoreLastCheckpoint(role);
  return NextResponse.json({
    ok: result.restored,
    restoredLabel: result.label,
    snapshot: buildPublicSnapshot(),
  });
}
