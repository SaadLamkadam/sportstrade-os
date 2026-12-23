import { createServerClient } from "@supabase/ssr";
import type { EnvLike } from "./core";

export type FieldMergeRule =
  | "max"
  | "min"
  | "union"
  | "latest"
  | { kind: "unionByKey"; key: string; maxItems?: number }
  | { kind: "recordMax" };

/**
 * Deterministic, field-level CRDT-inspired state merger for reconciling
 * offline guest progress with cloud state upon sign-in.
 */
export function mergeAppState<T extends { updatedAt?: number }>(
  local: T,
  remote: T,
  rules: Partial<Record<keyof T, FieldMergeRule>>,
): T {
  const localTs = typeof local.updatedAt === "number" ? local.updatedAt : 0;
  const remoteTs = typeof remote.updatedAt === "number" ? remote.updatedAt : 0;
  const primary = remoteTs > localTs ? remote : local;
  const merged = { ...primary } as Record<string, unknown>;
  const localRec = local as unknown as Record<string, unknown>;
  const remoteRec = remote as unknown as Record<string, unknown>;

  for (const [field, rule] of Object.entries(rules) as [string, FieldMergeRule | undefined][]) {
    if (!rule) continue;
    const lVal = localRec[field];
    const rVal = remoteRec[field];

    if (rule === "max" && typeof lVal === "number" && typeof rVal === "number") {
      merged[field] = Math.max(lVal, rVal);
    } else if (rule === "min" && typeof lVal === "number" && typeof rVal === "number") {
      merged[field] = Math.min(lVal, rVal);
    } else if (rule === "union" && Array.isArray(lVal) && Array.isArray(rVal)) {
      merged[field] = [...new Set([...rVal, ...lVal])];
    } else if (rule === "latest") {
      merged[field] = remoteTs >= localTs ? rVal : lVal;
    } else if (typeof rule === "object" && rule.kind === "recordMax") {
      const out: Record<string, number> = {};
      const lObj = (lVal && typeof lVal === "object" ? lVal : {}) as Record<string, number>;
      const rObj = (rVal && typeof rVal === "object" ? rVal : {}) as Record<string, number>;
      for (const key of new Set([...Object.keys(lObj), ...Object.keys(rObj)])) {
        const a = typeof lObj[key] === "number" ? lObj[key] : 0;
        const b = typeof rObj[key] === "number" ? rObj[key] : 0;
        out[key] = Math.max(a, b);
      }
      merged[field] = out;
    } else if (typeof rule === "object" && rule.kind === "unionByKey" && Array.isArray(lVal) && Array.isArray(rVal)) {
      const byKey = new Map<string, unknown>();
      for (const item of [...lVal, ...rVal]) {
        if (item && typeof item === "object") {
          const rec = item as Record<string, unknown>;
          const k = String(rec[rule.key] ?? "");
          if (k) byKey.set(k, item);
        }
      }
      const list = [...byKey.values()];
      merged[field] = typeof rule.maxItems === "number" ? list.slice(0, rule.maxItems) : list;
    }
  }

  merged.updatedAt = Math.max(localTs, remoteTs);
  return merged as T;
}

export type UserRole = "user" | "staff" | "admin";

export interface VerifiedAuthUser {
  id: string;
  email: string | null;
}

export interface UserProfileRecord {
  userId: string;
  email: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  role: UserRole;
  suspendedAt: string | null;
  lastSeenAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AppStateRecord<TState = Record<string, unknown>> {
  appId: string;
  userId: string;
  state: TState;
  schemaVersion: number;
  updatedAt: string;
}

export interface AuditLogRecord {
  appId: string;
  actorHash: string;
  action: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface UserDirectoryRepository {
  getUserProfile(userId: string): Promise<UserProfileRecord | null>;
  upsertUserProfile(input: {
    userId: string;
    email?: string | null;
    displayName?: string | null;
    avatarUrl?: string | null;
  }): Promise<UserProfileRecord>;
  listUsers(limit?: number): Promise<UserProfileRecord[]>;
  setUserSuspension(userId: string, suspendedAt: string | null): Promise<void>;
  setUserRole(userId: string, role: UserRole): Promise<void>;
  getAppState<TState>(appId: string, userId: string): Promise<AppStateRecord<TState> | null>;
  upsertAppState<TState>(appId: string, userId: string, state: TState, schemaVersion?: number): Promise<AppStateRecord<TState>>;
  appendAuditLog(entry: Omit<AuditLogRecord, "createdAt">): Promise<void>;
  listAuditLogs(appId: string, limit?: number): Promise<AuditLogRecord[]>;
}

export class MemoryUserDirectoryRepo implements UserDirectoryRepository {
  private users = new Map<string, UserProfileRecord>();
  private states = new Map<string, AppStateRecord<unknown>>();
  private audits: AuditLogRecord[] = [];

  async getUserProfile(userId: string): Promise<UserProfileRecord | null> {
    return this.users.get(userId) ?? null;
  }

  async upsertUserProfile(input: {
    userId: string;
    email?: string | null;
    displayName?: string | null;
    avatarUrl?: string | null;
  }): Promise<UserProfileRecord> {
    const now = new Date().toISOString();
    const existing = this.users.get(input.userId);
    const next: UserProfileRecord = {
      userId: input.userId,
      email: input.email !== undefined ? input.email : (existing?.email ?? null),
      displayName: input.displayName !== undefined ? input.displayName : (existing?.displayName ?? null),
      avatarUrl: input.avatarUrl !== undefined ? input.avatarUrl : (existing?.avatarUrl ?? null),
      // Self-service upserts NEVER alter role or suspendedAt.
      role: existing?.role ?? "user",
      suspendedAt: existing?.suspendedAt ?? null,
      lastSeenAt: now,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    this.users.set(input.userId, next);
    return next;
  }

  async listUsers(limit = 100): Promise<UserProfileRecord[]> {
    return [...this.users.values()].slice(0, limit);
  }

  async setUserSuspension(userId: string, suspendedAt: string | null): Promise<void> {
    const existing = this.users.get(userId);
    if (!existing) return;
    this.users.set(userId, { ...existing, suspendedAt, updatedAt: new Date().toISOString() });
  }

  async setUserRole(userId: string, role: UserRole): Promise<void> {
    const existing = this.users.get(userId);
    if (!existing) return;
    this.users.set(userId, { ...existing, role, updatedAt: new Date().toISOString() });
  }

  async getAppState<TState>(appId: string, userId: string): Promise<AppStateRecord<TState> | null> {
    return (this.states.get(`${appId}:${userId}`) as AppStateRecord<TState> | undefined) ?? null;
  }

  async upsertAppState<TState>(
    appId: string,
    userId: string,
    state: TState,
    schemaVersion = 1,
  ): Promise<AppStateRecord<TState>> {
    const record: AppStateRecord<TState> = {
      appId,
      userId,
      state,
      schemaVersion,
      updatedAt: new Date().toISOString(),
    };
    this.states.set(`${appId}:${userId}`, record);
    return record;
  }

  async appendAuditLog(entry: Omit<AuditLogRecord, "createdAt">): Promise<void> {
    this.audits.unshift({ ...entry, createdAt: new Date().toISOString() });
  }

  async listAuditLogs(appId: string, limit = 50): Promise<AuditLogRecord[]> {
    return this.audits.filter((a) => a.appId === appId).slice(0, limit);
  }
}

export class SupabaseRestUserDirectoryRepo implements UserDirectoryRepository {
  constructor(private env: EnvLike = process.env) {}

  private headers(): Record<string, string> {
    const key = this.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
    return { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
  }

  async getUserProfile(userId: string): Promise<UserProfileRecord | null> {
    const url = this.env.NEXT_PUBLIC_SUPABASE_URL;
    if (!url || !this.env.SUPABASE_SERVICE_ROLE_KEY) return null;
    const res = await fetch(`${url}/rest/v1/saas_users?user_id=eq.${encodeURIComponent(userId)}&select=*`, {
      headers: this.headers(),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const rows = (await res.json()) as {
      user_id: string;
      email: string | null;
      display_name: string | null;
      avatar_url: string | null;
      role: UserRole;
      suspended_at: string | null;
      last_seen_at: string | null;
      created_at: string;
      updated_at: string;
    }[];
    const r = rows[0];
    if (!r) return null;
    return {
      userId: r.user_id,
      email: r.email,
      displayName: r.display_name,
      avatarUrl: r.avatar_url,
      role: r.role,
      suspendedAt: r.suspended_at,
      lastSeenAt: r.last_seen_at,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  }

  async upsertUserProfile(input: {
    userId: string;
    email?: string | null;
    displayName?: string | null;
    avatarUrl?: string | null;
  }): Promise<UserProfileRecord> {
    const url = this.env.NEXT_PUBLIC_SUPABASE_URL;
    const now = new Date().toISOString();
    const payload: Record<string, unknown> = { user_id: input.userId, last_seen_at: now, updated_at: now };
    if (input.email !== undefined) payload.email = input.email;
    if (input.displayName !== undefined) payload.display_name = input.displayName;
    if (input.avatarUrl !== undefined) payload.avatar_url = input.avatarUrl;
    if (url && this.env.SUPABASE_SERVICE_ROLE_KEY) {
      await fetch(`${url}/rest/v1/saas_users`, {
        method: "POST",
        headers: { ...this.headers(), Prefer: "resolution=merge-duplicates" },
        body: JSON.stringify(payload),
      });
    }
    return (await this.getUserProfile(input.userId)) ?? {
      userId: input.userId,
      email: input.email ?? null,
      displayName: input.displayName ?? null,
      avatarUrl: input.avatarUrl ?? null,
      role: "user",
      suspendedAt: null,
      lastSeenAt: now,
      createdAt: now,
      updatedAt: now,
    };
  }

  async listUsers(limit = 100): Promise<UserProfileRecord[]> {
    const url = this.env.NEXT_PUBLIC_SUPABASE_URL;
    if (!url || !this.env.SUPABASE_SERVICE_ROLE_KEY) return [];
    const res = await fetch(`${url}/rest/v1/saas_users?select=*&order=created_at.desc&limit=${limit}`, {
      headers: this.headers(),
      cache: "no-store",
    });
    if (!res.ok) return [];
    const rows = (await res.json()) as {
      user_id: string;
      email: string | null;
      display_name: string | null;
      avatar_url: string | null;
      role: UserRole;
      suspended_at: string | null;
      last_seen_at: string | null;
      created_at: string;
      updated_at: string;
    }[];
    return rows.map((r) => ({
      userId: r.user_id,
      email: r.email,
      displayName: r.display_name,
      avatarUrl: r.avatar_url,
      role: r.role,
      suspendedAt: r.suspended_at,
      lastSeenAt: r.last_seen_at,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  }

  async setUserSuspension(userId: string, suspendedAt: string | null): Promise<void> {
    const url = this.env.NEXT_PUBLIC_SUPABASE_URL;
    if (!url || !this.env.SUPABASE_SERVICE_ROLE_KEY) return;
    await fetch(`${url}/rest/v1/saas_users?user_id=eq.${encodeURIComponent(userId)}`, {
      method: "PATCH",
      headers: this.headers(),
      body: JSON.stringify({ suspended_at: suspendedAt, updated_at: new Date().toISOString() }),
    });
  }

  async setUserRole(userId: string, role: UserRole): Promise<void> {
    const url = this.env.NEXT_PUBLIC_SUPABASE_URL;
    if (!url || !this.env.SUPABASE_SERVICE_ROLE_KEY) return;
    await fetch(`${url}/rest/v1/saas_users?user_id=eq.${encodeURIComponent(userId)}`, {
      method: "PATCH",
      headers: this.headers(),
      body: JSON.stringify({ role, updated_at: new Date().toISOString() }),
    });
  }

  async getAppState<TState>(appId: string, userId: string): Promise<AppStateRecord<TState> | null> {
    const url = this.env.NEXT_PUBLIC_SUPABASE_URL;
    if (!url || !this.env.SUPABASE_SERVICE_ROLE_KEY) return null;
    const res = await fetch(
      `${url}/rest/v1/saas_app_states?app_id=eq.${encodeURIComponent(appId)}&user_id=eq.${encodeURIComponent(userId)}&select=*`,
      { headers: this.headers(), cache: "no-store" },
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as {
      app_id: string;
      user_id: string;
      state: TState;
      schema_version: number;
      updated_at: string;
    }[];
    const r = rows[0];
    if (!r) return null;
    return {
      appId: r.app_id,
      userId: r.user_id,
      state: r.state,
      schemaVersion: r.schema_version,
      updatedAt: r.updated_at,
    };
  }

  async upsertAppState<TState>(
    appId: string,
    userId: string,
    state: TState,
    schemaVersion = 1,
  ): Promise<AppStateRecord<TState>> {
    const url = this.env.NEXT_PUBLIC_SUPABASE_URL;
    const updatedAt = new Date().toISOString();
    if (url && this.env.SUPABASE_SERVICE_ROLE_KEY) {
      await fetch(`${url}/rest/v1/saas_app_states`, {
        method: "POST",
        headers: { ...this.headers(), Prefer: "resolution=merge-duplicates" },
        body: JSON.stringify({ app_id: appId, user_id: userId, state, schema_version: schemaVersion, updated_at: updatedAt }),
      });
    }
    return { appId, userId, state, schemaVersion, updatedAt };
  }

  async appendAuditLog(entry: Omit<AuditLogRecord, "createdAt">): Promise<void> {
    const url = this.env.NEXT_PUBLIC_SUPABASE_URL;
    if (!url || !this.env.SUPABASE_SERVICE_ROLE_KEY) return;
    await fetch(`${url}/rest/v1/saas_audit_log`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({
        app_id: entry.appId,
        actor_hash: entry.actorHash,
        action: entry.action,
        metadata: entry.metadata,
      }),
    });
  }

  async listAuditLogs(appId: string, limit = 50): Promise<AuditLogRecord[]> {
    const url = this.env.NEXT_PUBLIC_SUPABASE_URL;
    if (!url || !this.env.SUPABASE_SERVICE_ROLE_KEY) return [];
    const res = await fetch(
      `${url}/rest/v1/saas_audit_log?app_id=eq.${encodeURIComponent(appId)}&select=*&order=created_at.desc&limit=${limit}`,
      { headers: this.headers(), cache: "no-store" },
    );
    if (!res.ok) return [];
    const rows = (await res.json()) as {
      app_id: string;
      actor_hash: string;
      action: string;
      metadata: Record<string, unknown>;
      created_at: string;
    }[];
    return rows.map((r) => ({
      appId: r.app_id,
      actorHash: r.actor_hash,
      action: r.action,
      metadata: r.metadata,
      createdAt: r.created_at,
    }));
  }
}

export function parseCookieHeader(cookieHeader: string | null): { name: string; value: string }[] {
  if (!cookieHeader) return [];
  return cookieHeader
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const idx = part.indexOf("=");
      if (idx < 0) return { name: part, value: "" };
      return { name: part.slice(0, idx).trim(), value: decodeURIComponent(part.slice(idx + 1).trim()) };
    });
}

export function hasSupabaseSessionCookie(cookieHeader: string | null): boolean {
  return parseCookieHeader(cookieHeader).some((c) => c.name.startsWith("sb-"));
}

/**
 * Extracts a Supabase Bearer token from Authorization header if present.
 */
export function extractBearerToken(request: Request): string | null {
  const header = request.headers.get("authorization") ?? "";
  if (!header.toLowerCase().startsWith("bearer ")) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

export async function verifySupabaseUser(
  accessToken: string | null,
  env: EnvLike = process.env,
): Promise<VerifiedAuthUser | null> {
  if (!accessToken) return null;
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  try {
    const res = await fetch(`${url}/auth/v1/user`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { id?: string; email?: string };
    if (!data.id) return null;
    return { id: data.id, email: data.email ?? null };
  } catch {
    return null;
  }
}

/**
 * Unified Cookie + Bearer session resolver with immediate suspension check.
 */
export async function resolveRequestUser(
  request: Request,
  options?: {
    env?: EnvLike;
    userRepo?: UserDirectoryRepository;
    verifier?: (token: string | null, env: EnvLike) => Promise<VerifiedAuthUser | null>;
  },
): Promise<{ user: VerifiedAuthUser | null; profile: UserProfileRecord | null; suspended: boolean }> {
  const env = options?.env ?? process.env;
  const verifier = options?.verifier ?? verifySupabaseUser;
  let user: VerifiedAuthUser | null = null;

  const bearer = extractBearerToken(request);
  if (bearer) {
    user = await verifier(bearer, env);
  } else if (hasSupabaseSessionCookie(request.headers.get("cookie")) && env.NEXT_PUBLIC_SUPABASE_URL && env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    try {
      const cookies = parseCookieHeader(request.headers.get("cookie"));
      const supabase = createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
        cookies: {
          getAll: () => cookies,
          setAll: () => undefined,
        },
      });
      const { data } = await supabase.auth.getUser();
      if (data.user?.id) user = { id: data.user.id, email: data.user.email ?? null };
    } catch {
      user = null;
    }
  }

  if (!user) return { user: null, profile: null, suspended: false };

  const profile = options?.userRepo ? await options.userRepo.getUserProfile(user.id) : null;
  if (profile?.suspendedAt) {
    return { user: null, profile, suspended: true };
  }
  return { user, profile, suspended: false };
}

export function isAdminIdentity(
  user: VerifiedAuthUser | null,
  profile: UserProfileRecord | null,
  env: EnvLike = process.env,
): boolean {
  if (!user || profile?.suspendedAt) return false;
  if (profile?.role === "admin") return true;
  if (!user.email) return false;
  const allow = (env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return allow.includes(user.email.trim().toLowerCase());
}

export function buildSupabaseOAuthUrl(
  provider: "google" | "apple" | "github",
  redirectTo: string,
  env: EnvLike = process.env,
): string | null {
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return null;
  const params = new URLSearchParams({ provider, redirect_to: redirectTo });
  return `${url}/auth/v1/authorize?${params.toString()}`;
}

export async function sendSupabaseOtp(
  email: string,
  redirectTo: string,
  env: EnvLike = process.env,
): Promise<{ ok: boolean; error?: string }> {
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return { ok: false, error: "Auth backend not configured" };
  try {
    const res = await fetch(`${url}/auth/v1/otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: anonKey },
      body: JSON.stringify({ email, create_user: true, options: { emailRedirectTo: redirectTo } }),
    });
    if (!res.ok) return { ok: false, error: `OTP failed (${res.status})` };
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not send login link" };
  }
}

export async function sendSupabasePasswordReset(
  email: string,
  redirectTo: string,
  env: EnvLike = process.env,
): Promise<{ ok: boolean; error?: string }> {
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return { ok: false, error: "Auth backend not configured" };
  try {
    const res = await fetch(`${url}/auth/v1/recover?redirect_to=${encodeURIComponent(redirectTo)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: anonKey },
      body: JSON.stringify({ email }),
    });
    if (!res.ok) return { ok: false, error: `Password reset failed (${res.status})` };
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not send reset email" };
  }
}

export async function deleteSupabaseAuthUser(
  userId: string,
  env: EnvLike = process.env,
): Promise<boolean> {
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return false;
  try {
    const res = await fetch(`${url}/auth/v1/admin/users/${encodeURIComponent(userId)}`, {
      method: "DELETE",
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
    });
    return res.ok;
  } catch {
    return false;
  }
}
