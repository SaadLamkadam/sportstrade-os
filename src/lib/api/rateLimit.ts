import { TradeProblemError } from "@/lib/domain/errors";

interface BucketState {
  tokens: number;
  lastRefillMs: number;
}

const buckets = new Map<string, BucketState>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
  backend: "upstash" | "memory";
}

/**
 * Rate limiter for mutating routes.
 * Uses Upstash Redis REST API when UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN
 * are configured; falls back to an in-process token bucket otherwise.
 */
export async function checkWriteRateLimit(
  subjectKey: string,
  maxPerMinute = Number(process.env.SPORTSTRADE_RATE_LIMIT_MAX || 120),
): Promise<RateLimitResult> {
  const upstashUrl = process.env.UPSTASH_REDIS_REST_URL;
  const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (upstashUrl && upstashToken) {
    try {
      const windowKey = `st_rl:${subjectKey}:${Math.floor(Date.now() / 60_000)}`;
      const res = await fetch(`${upstashUrl.replace(/\/$/, "")}/incr/${encodeURIComponent(windowKey)}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${upstashToken}` },
      });
      if (res.ok) {
        const data = (await res.json()) as { result?: number };
        const count = Number(data.result ?? 1);
        if (count === 1) {
          void fetch(`${upstashUrl.replace(/\/$/, "")}/expire/${encodeURIComponent(windowKey)}/60`, {
            method: "POST",
            headers: { Authorization: `Bearer ${upstashToken}` },
          });
        }
        return {
          allowed: count <= maxPerMinute,
          remaining: Math.max(0, maxPerMinute - count),
          retryAfterSec: count > maxPerMinute ? 60 : 0,
          backend: "upstash",
        };
      }
    } catch {
      // Fall through to in-process limiter if Redis is momentarily unreachable
    }
  }

  const now = Date.now();
  const refillRatePerMs = maxPerMinute / 60_000;
  let state = buckets.get(subjectKey);
  if (!state) {
    state = { tokens: maxPerMinute, lastRefillMs: now };
    buckets.set(subjectKey, state);
  }
  const elapsed = Math.max(0, now - state.lastRefillMs);
  state.tokens = Math.min(maxPerMinute, state.tokens + elapsed * refillRatePerMs);
  state.lastRefillMs = now;

  if (state.tokens < 1) {
    const retryAfterSec = Math.max(1, Math.ceil((1 - state.tokens) / refillRatePerMs / 1000));
    return { allowed: false, remaining: 0, retryAfterSec, backend: "memory" };
  }

  state.tokens -= 1;
  return {
    allowed: true,
    remaining: Math.floor(state.tokens),
    retryAfterSec: 0,
    backend: "memory",
  };
}

export async function assertWriteRateLimit(req: Request, scope: string): Promise<void> {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const result = await checkWriteRateLimit(`${scope}:${ip}`);
  if (!result.allowed) {
    throw new TradeProblemError(
      "ST-4029",
      429,
      "RATE_LIMITED",
      `Too many write requests. Retry after ${result.retryAfterSec}s.`,
    );
  }
}

export function resetRateLimitBuckets(): void {
  buckets.clear();
}

export const MAX_MUTATION_BODY_BYTES = 65_536;

export function assertPayloadSize(req: Request, maxBytes = MAX_MUTATION_BODY_BYTES): void {
  const lenHeader = req.headers.get("content-length");
  if (!lenHeader) return;
  const len = Number(lenHeader);
  if (Number.isFinite(len) && len > maxBytes) {
    throw new TradeProblemError(
      "ST-4013",
      413,
      "PAYLOAD_TOO_LARGE",
      `Request body (${len} bytes) exceeds maximum allowed ${maxBytes} bytes.`,
    );
  }
}
