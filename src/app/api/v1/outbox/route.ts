import { NextResponse } from "next/server";
import { getPersistenceStore } from "@/lib/store/store";

export async function GET() {
  const store = getPersistenceStore();
  const emails = await store.listOutbox("valletta-imports");
  return NextResponse.json({
    ok: true,
    persistenceMode: store.mode,
    count: emails.length,
    emails,
  });
}
