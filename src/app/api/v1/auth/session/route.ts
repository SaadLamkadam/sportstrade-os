import { NextResponse } from "next/server";
import { z } from "zod";
import {
  DEMO_PERSONAS,
  SESSION_COOKIE_NAME,
  buildSessionCookieHeader,
  hashPassword,
  readCookieFromHeader,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
  type StoredUserRecord,
} from "@/lib/auth/session";
import { appendAuditEntry } from "@/lib/domain/auditObservabilityFlags";
import { nowUtc, TradeProblemError } from "@/lib/domain/errors";
import { getTradeState } from "@/lib/store/tradeStore";

const globalForUsers = globalThis as unknown as {
  __sportstradeUsers?: StoredUserRecord[];
};

function getUsers(): StoredUserRecord[] {
  if (!globalForUsers.__sportstradeUsers) {
    globalForUsers.__sportstradeUsers = [];
  }
  return globalForUsers.__sportstradeUsers;
}

const RegisterSchema = z.object({
  action: z.literal("register"),
  displayName: z.string().trim().min(2).max(80),
  email: z.string().trim().email(),
  organization: z.string().trim().min(2).max(120),
  role: z.enum(["buyer", "warehouse", "retailer", "admin"]).default("buyer"),
  password: z.string().min(8).max(128),
});

const LoginSchema = z.object({
  action: z.literal("login"),
  email: z.string().trim().email(),
  password: z.string().min(1).max(128),
});

const SwitchDemoSchema = z.object({
  action: z.literal("switch_demo_role"),
  role: z.enum(["admin", "buyer", "warehouse", "retailer"]),
});

const BodySchema = z.discriminatedUnion("action", [RegisterSchema, LoginSchema, SwitchDemoSchema]);

export async function GET(req: Request) {
  const token = readCookieFromHeader(req.headers.get("cookie"), SESSION_COOKIE_NAME);
  const session = verifySessionToken(token);
  return NextResponse.json(
    {
      authenticated: Boolean(session),
      session,
      demoPersonas: DEMO_PERSONAS,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(req: Request) {
  try {
    const body = BodySchema.parse(await req.json());
    const state = getTradeState();
    const issuedAtUtc = nowUtc();
    const expUtc = new Date(Date.now() + 1000 * 60 * 60 * 24 * 7).toISOString();

    if (body.action === "switch_demo_role") {
      const persona = DEMO_PERSONAS.find((p) => p.role === body.role) ?? DEMO_PERSONAS[0];
      const token = signSessionToken({
        sub: `demo-${persona.role}`,
        email: persona.email,
        displayName: persona.displayName,
        organization: persona.organization,
        role: persona.role,
        authMode: "demo_persona",
        issuedAtUtc,
        expUtc,
      });
      const res = NextResponse.json({
        ok: true,
        session: verifySessionToken(token),
      });
      res.headers.append("Set-Cookie", buildSessionCookieHeader(token));
      return res;
    }

    if (body.action === "register") {
      const users = getUsers();
      const emailLower = body.email.toLowerCase();
      if (users.some((u) => u.email.toLowerCase() === emailLower)) {
        return NextResponse.json(
          { code: "ST-4008", detail: "An account with this email already exists. Please sign in." },
          { status: 409 },
        );
      }
      const { salt, hashHex } = hashPassword(body.password);
      const user: StoredUserRecord = {
        id: `usr_${Date.now().toString(36)}`,
        email: emailLower,
        displayName: body.displayName,
        organization: body.organization,
        role: body.role,
        passwordSalt: salt,
        passwordHashHex: hashHex,
        createdAtUtc: issuedAtUtc,
      };
      users.push(user);
      appendAuditEntry(state.auditChain, user.role, "USER_REGISTERED", user.id, {
        organization: user.organization,
        role: user.role,
      });

      const token = signSessionToken({
        sub: user.id,
        email: user.email,
        displayName: user.displayName,
        organization: user.organization,
        role: user.role,
        authMode: "registered_account",
        issuedAtUtc,
        expUtc,
      });
      const res = NextResponse.json(
        {
          ok: true,
          session: verifySessionToken(token),
        },
        { status: 201 },
      );
      res.headers.append("Set-Cookie", buildSessionCookieHeader(token));
      return res;
    }

    // Login
    const users = getUsers();
    const emailLower = body.email.toLowerCase();
    const found = users.find((u) => u.email.toLowerCase() === emailLower);
    if (!found || !verifyPassword(body.password, found.passwordSalt, found.passwordHashHex)) {
      return NextResponse.json(
        { code: "ST-1013", detail: "Invalid email or password. Use Sign Up or select a demo persona." },
        { status: 401 },
      );
    }

    const token = signSessionToken({
      sub: found.id,
      email: found.email,
      displayName: found.displayName,
      organization: found.organization,
      role: found.role,
      authMode: "registered_account",
      issuedAtUtc,
      expUtc,
    });
    const res = NextResponse.json({
      ok: true,
      session: verifySessionToken(token),
    });
    res.headers.append("Set-Cookie", buildSessionCookieHeader(token));
    return res;
  } catch (err) {
    if (err instanceof TradeProblemError) {
      return NextResponse.json(err.toProblemJson("/api/v1/auth/session"), {
        status: err.status,
        headers: { "Content-Type": "application/problem+json" },
      });
    }
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        {
          code: "ST-4002",
          status: 422,
          title: "VALIDATION_FAILED",
          detail: err.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
        },
        { status: 422, headers: { "Content-Type": "application/problem+json" } },
      );
    }
    return NextResponse.json(
      { code: "ST-4002", detail: err instanceof Error ? err.message : "Invalid authentication payload." },
      { status: 422 },
    );
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.headers.append("Set-Cookie", `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
  return res;
}
