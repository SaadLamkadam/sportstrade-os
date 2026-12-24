import { NextResponse } from "next/server";
import { evaluateUsabilityReport } from "@/lib/domain/usabilityEngine";

export async function GET() {
  const report = evaluateUsabilityReport({
    hasUndo: true,
    hasCommandPalette: true,
    hasUrlState: true,
  });
  return NextResponse.json({ ok: true, report });
}

export async function POST() {
  const report = evaluateUsabilityReport({
    hasUndo: true,
    hasCommandPalette: true,
    hasUrlState: true,
  });
  return NextResponse.json({ ok: true, report });
}
