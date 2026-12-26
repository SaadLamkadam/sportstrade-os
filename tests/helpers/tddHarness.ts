import { NextRequest } from "next/server";
import { expect } from "vitest";
import { signSessionToken } from "@/lib/auth/session";
import { clearIdempotencyCache } from "@/lib/api/idempotency";
import { resetRateLimitBuckets } from "@/lib/api/rateLimit";
import { verifyAuditChain } from "@/lib/domain/auditObservabilityFlags";
import { ERROR_CATALOG } from "@/lib/domain/errors";
import { PROBLEM_COPY } from "@/lib/domain/problemCopy";
import { resetErgonomicsExtensions } from "@/lib/store/ergonomicsOperations";
import { resetParityState } from "@/lib/store/shopifyParityStore";
import { getTradeState } from "@/lib/store/tradeStore";
import type { TradeRole } from "@/lib/domain/inventoryLedger";

export function resetTestWorld(): void {
  const g = globalThis as unknown as {
    __sportstradeState?: unknown;
    __sportstradeUndoStack?: unknown;
    __sportstradeUsers?: unknown;
    __sportstradeMemoryIdemp?: unknown;
    __sportstradeMemoryAudit?: unknown;
    __sportstradeMemoryOutbox?: unknown;
    __sportstradeMemoryCarts?: unknown;
  };
  g.__sportstradeState = undefined;
  g.__sportstradeUndoStack = [];
  g.__sportstradeUsers = [];
  g.__sportstradeMemoryIdemp = undefined;
  g.__sportstradeMemoryAudit = undefined;
  g.__sportstradeMemoryOutbox = undefined;
  g.__sportstradeMemoryCarts = undefined;
  resetErgonomicsExtensions();
  resetParityState();
  clearIdempotencyCache();
  resetRateLimitBuckets();
}

export function makeSessionCookie(
  role: TradeRole = "admin",
  authMode: "demo_persona" | "registered_account" = "demo_persona",
): string {
  const token = signSessionToken({
    sub: `tdd-${authMode}-${role}`,
    email: `${role}@sportstrade-tdd.example`,
    displayName: `TDD ${role}`,
    organization: "Valletta Athletic Imports Ltd.",
    role,
    authMode,
    issuedAtUtc: new Date().toISOString(),
    expUtc: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  });
  return `sportstrade_session=${encodeURIComponent(token)}`;
}

let seq = 0;

export function apiReq(
  path: string,
  opts?: {
    method?: string;
    role?: TradeRole;
    authMode?: "demo_persona" | "registered_account";
    anonymous?: boolean;
    idempotencyKey?: string | null;
    body?: unknown;
    headers?: Record<string, string>;
  },
): NextRequest {
  const method = (opts?.method ?? "GET").toUpperCase();
  const headers: Record<string, string> = { ...(opts?.headers ?? {}) };

  if (!opts?.anonymous) {
    headers.cookie = makeSessionCookie(opts?.role ?? "admin", opts?.authMode ?? "demo_persona");
  }

  const isMutating = method === "POST" || method === "PATCH" || method === "PUT" || method === "DELETE";
  if (isMutating) {
    if (opts?.idempotencyKey === null) {
      // Explicitly omit Idempotency-Key to test ST-1006 rejection
    } else {
      headers["idempotency-key"] = opts?.idempotencyKey ?? `tdd-idem-${++seq}-${Date.now()}`;
    }
  }

  let bodyStr: string | undefined;
  if (opts?.body !== undefined) {
    headers["content-type"] = headers["content-type"] ?? "application/json";
    bodyStr = JSON.stringify(opts.body);
  }

  return new NextRequest(`http://127.0.0.1:3135${path}`, {
    method,
    headers,
    body: bodyStr,
  });
}

export async function expectProblem(
  res: Response,
  expectedStatus: number,
  expectedCode: string,
): Promise<Record<string, unknown>> {
  expect(res.status).toBe(expectedStatus);
  const json = (await res.json()) as Record<string, unknown>;
  expect(json.code).toBe(expectedCode);
  expect(ERROR_CATALOG.some((e) => e.code === expectedCode)).toBe(true);
  expect(Boolean(PROBLEM_COPY[expectedCode])).toBe(true);
  return json;
}

export function assertAuditChainValid(): void {
  const check = verifyAuditChain(getTradeState().auditChain);
  expect(check.valid).toBe(true);
}
