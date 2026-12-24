import { NextResponse } from "next/server";
import { evaluateRedTeamAudit } from "@/lib/domain/usabilityEngine";
import { getTradeState } from "@/lib/store/tradeStore";

export async function GET() {
  const report = await evaluateRedTeamAudit(getTradeState());
  return NextResponse.json({ ok: true, report });
}

export async function POST() {
  const report = await evaluateRedTeamAudit(getTradeState());
  return NextResponse.json({ ok: true, report });
}
