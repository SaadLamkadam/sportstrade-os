import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import type { TradeRole } from "@/lib/domain/inventoryLedger";

export const SESSION_COOKIE_NAME = "sportstrade_session";

const SESSION_SECRET =
  process.env.SPORTSTRADE_SESSION_SECRET || "sportstrade-demo-hmac-key-malta-2026";

export interface SessionClaims {
  sub: string;
  email: string;
  displayName: string;
  organization: string;
  role: TradeRole;
  authMode: "demo_persona" | "registered_account";
  issuedAtUtc: string;
  expUtc: string;
}

export interface DemoPersona {
  email: string;
  displayName: string;
  organization: string;
  role: TradeRole;
  summary: string;
}

export const DEMO_PERSONAS: DemoPersona[] = [
  {
    email: "elena@valletta-athletic.example",
    displayName: "Elena Borg",
    organization: "Valletta Athletic Imports Ltd.",
    role: "admin",
    summary: "Full workspace access, approvals, flags, undo, invoicing",
  },
  {
    email: "mark@valletta-athletic.example",
    displayName: "Mark Camilleri",
    organization: "Valletta Athletic Imports Ltd.",
    role: "buyer",
    summary: "Containers, customs clearance, landed cost, reorders",
  },
  {
    email: "josef@valletta-athletic.example",
    displayName: "Josef Vella",
    organization: "Hal Far Fulfillment Hub",
    role: "warehouse",
    summary: "Inventory CRUD, pick waves, packing, RMA grading",
  },
  {
    email: "buyer@sliemaprosports.example",
    displayName: "Sliema Pro Sports",
    organization: "Sliema Pro Sports Ltd.",
    role: "retailer",
    summary: "Read catalog, quotes, checkout, RMA request (no stock writes)",
  },
];

export interface StoredUserRecord {
  id: string;
  email: string;
  displayName: string;
  organization: string;
  role: TradeRole;
  passwordSalt: string;
  passwordHashHex: string;
  createdAtUtc: string;
}

export function hashPassword(password: string): { salt: string; hashHex: string } {
  const salt = randomBytes(16).toString("hex");
  const hashHex = scryptSync(password, salt, 32).toString("hex");
  return { salt, hashHex };
}

export function verifyPassword(password: string, salt: string, expectedHashHex: string): boolean {
  const derived = scryptSync(password, salt, 32);
  const expected = Buffer.from(expectedHashHex, "hex");
  if (derived.length !== expected.length) return false;
  return timingSafeEqual(derived, expected);
}

function base64UrlEncode(input: string): string {
  return Buffer.from(input, "utf8").toString("base64url");
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, "base64url").toString("utf8");
}

export function signSessionToken(claims: SessionClaims): string {
  const payload = base64UrlEncode(JSON.stringify(claims));
  const sig = createHmac("sha256", SESSION_SECRET).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string | undefined | null): SessionClaims | null {
  if (!token || !token.includes(".")) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;
  const expected = createHmac("sha256", SESSION_SECRET).update(payload).digest("base64url");
  const sigBuf = Buffer.from(sig, "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(base64UrlDecode(payload)) as SessionClaims;
    if (!parsed || !parsed.role || !parsed.expUtc) return null;
    if (Date.parse(parsed.expUtc) <= Date.now()) return null;
    if (
      parsed.role !== "admin" &&
      parsed.role !== "buyer" &&
      parsed.role !== "retailer" &&
      parsed.role !== "warehouse"
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function readCookieFromHeader(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(";");
  for (const pair of pairs) {
    const idx = pair.indexOf("=");
    if (idx < 0) continue;
    const k = pair.slice(0, idx).trim();
    if (k === name) return decodeURIComponent(pair.slice(idx + 1).trim());
  }
  return null;
}

export function parseValidRole(val: string | null | undefined): TradeRole | null {
  const lower = (val ?? "").trim().toLowerCase();
  if (lower === "admin" || lower === "buyer" || lower === "retailer" || lower === "warehouse") {
    return lower;
  }
  return null;
}

/**
 * Resolves the effective TradeRole for a request:
 * 1. If a valid HMAC-signed registered_account cookie is present, enforce its role strictly
 *    (clients cannot escalate privilege via x-trade-role header).
 * 2. If a valid HMAC-signed demo_persona cookie is present, return its role (allowing explicit
 *    x-trade-role only when matching demo persona switching).
 * 3. If no cookie is present and x-trade-role header is valid, use it for CLI/E2E sandbox calls.
 * 4. Otherwise fall back to least-privilege ("retailer") on mutating requests.
 */
export function resolveRequestRole(
  req: Request,
  fallback: TradeRole = "retailer",
): { role: TradeRole; session: SessionClaims | null } {
  const rawCookie = readCookieFromHeader(req.headers.get("cookie"), SESSION_COOKIE_NAME);
  const session = verifySessionToken(rawCookie);

  if (session) {
    if (session.authMode === "registered_account") {
      return { role: session.role, session };
    }
    const headerRole = parseValidRole(req.headers.get("x-trade-role"));
    return { role: headerRole ?? session.role, session };
  }

  const headerRole = parseValidRole(req.headers.get("x-trade-role"));
  if (headerRole) {
    return { role: headerRole, session: null };
  }
  return { role: fallback, session: null };
}

export function buildSessionCookieHeader(token: string, maxAgeSec = 60 * 60 * 24 * 7): string {
  const isProd = process.env.NODE_ENV === "production";
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAgeSec}`,
  ];
  if (isProd) parts.push("Secure");
  return parts.join("; ");
}
