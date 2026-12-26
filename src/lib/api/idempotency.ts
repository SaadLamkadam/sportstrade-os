import { createHash } from "node:crypto";
import { TradeProblemError } from "@/lib/domain/errors";

export interface CachedIdempotencyEntry {
  key: string;
  payloadHash: string;
  statusCode: number;
  body: Record<string, unknown>;
  expiresAtMs: number;
}

const TTL_MS = 24 * 60 * 60 * 1000;
const cache = new Map<string, CachedIdempotencyEntry>();

export function hashRequestPayload(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

export function getIdempotencyEntry(key: string): CachedIdempotencyEntry | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (entry.expiresAtMs <= Date.now()) {
    cache.delete(key);
    return null;
  }
  return entry;
}

export function storeIdempotencyEntry(
  key: string,
  payloadHash: string,
  statusCode: number,
  body: Record<string, unknown>,
): void {
  cache.set(key, {
    key,
    payloadHash,
    statusCode,
    body,
    expiresAtMs: Date.now() + TTL_MS,
  });
}

export function assertIdempotencyKeyHeader(req: Request): string {
  const key = (req.headers.get("idempotency-key") ?? "").trim();
  if (key.length < 4) {
    throw new TradeProblemError(
      "ST-1006",
      400,
      "MISSING_IDEMPOTENCY_KEY",
      "A non-empty Idempotency-Key header (min 4 characters) is required on all mutating requests.",
    );
  }
  return key;
}

export function clearIdempotencyCache(): void {
  cache.clear();
}
