import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { TradeProblemError } from "@/lib/domain/errors";
import type { TradeRole } from "@/lib/domain/inventoryLedger";

export const SESSION_COOKIE_NAME = "sportstrade_session";

const DEV_EPHEMERAL_SECRET = randomBytes(32).toString("hex");

function getSessionSecret(): string | null {
  const configured = process.env.SPORTSTRADE_SESSION_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }
  if (process.env.NODE_ENV !== "production") {
    return process.env.SPORTSTRADE_DEV_SESSION_SECRET?.trim() || DEV_EPHEMERAL_SECRET;
  }
  return null;
}

const ROLE_PRIVILEGE_RANK: Record<TradeRole, number> = {
  retailer: 0,
  buyer: 1,
  warehouse: 1,
  admin: 3,
};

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
  const secret = getSessionSecret();
  if (!secret) {
    throw new TradeProblemError(
      "ST-5002",
      503,
      "AUTH_SECRET_NOT_CONFIGURED",
      "SPORTSTRADE_SESSION_SECRET is not configured in production.",
    );
  }
  const payload = base64UrlEncode(JSON.stringify(claims));
  const sig = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string | undefined | null): SessionClaims | null {
  const secret = getSessionSecret();
  if (!secret) return null;
  if (!token || !token.includes(".")) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;
  const expected = createHmac("sha256", secret).update(payload).digest("base64url");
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
 * Resolves the effective TradeRole strictly from the signed session cookie.
 * On mutating write routes, `x-trade-role` may ONLY narrow a demo_persona session;
 * it can NEVER escalate privilege or grant access without a valid session cookie.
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
    if (headerRole && ROLE_PRIVILEGE_RANK[headerRole] < ROLE_PRIVILEGE_RANK[session.role]) {
      return { role: headerRole, session };
    }
    return { role: session.role, session };
  }

  return { role: fallback, session: null };
}

export function resolveWriteRole(req: Request): { role: TradeRole; session: SessionClaims | null } {
  return resolveRequestRole(req, "retailer");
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
