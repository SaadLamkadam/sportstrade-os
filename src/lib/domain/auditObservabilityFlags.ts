import { createHash, randomBytes } from "node:crypto";
import { nowUtc } from "./errors";

export const GENESIS_HASH = "0".repeat(64);

export interface AuditEntry {
  seq: number;
  timestampUtc: string;
  actorRole: string;
  action: string;
  entityId: string;
  payloadHash: string;
  prevHash: string;
  entryHash: string;
}

export function computeAuditHash(
  entry: Omit<AuditEntry, "entryHash">,
): string {
  const preimage = [
    entry.seq,
    entry.timestampUtc,
    entry.actorRole,
    entry.action,
    entry.entityId,
    entry.payloadHash,
    entry.prevHash,
  ].join("|");
  return createHash("sha256").update(preimage).digest("hex");
}

export function appendAuditEntry(
  chain: AuditEntry[],
  actorRole: string,
  action: string,
  entityId: string,
  payload: unknown,
  timestampUtc?: string,
): AuditEntry {
  const prevHash = chain.length === 0 ? GENESIS_HASH : chain[chain.length - 1].entryHash;
  const payloadHash = createHash("sha256").update(JSON.stringify(payload)).digest("hex");
  const base: Omit<AuditEntry, "entryHash"> = {
    seq: chain.length + 1,
    timestampUtc: timestampUtc ?? nowUtc(),
    actorRole,
    action,
    entityId,
    payloadHash,
    prevHash,
  };
  const entry: AuditEntry = { ...base, entryHash: computeAuditHash(base) };
  chain.push(entry);
  return entry;
}

export function verifyAuditChain(chain: AuditEntry[]): {
  valid: boolean;
  length: number;
  headHash: string;
  brokenAtSeq: number | null;
} {
  let expectedPrev = GENESIS_HASH;
  for (const entry of chain) {
    if (entry.prevHash !== expectedPrev) {
      return {
        valid: false,
        length: chain.length,
        headHash: chain.length ? chain[chain.length - 1].entryHash : GENESIS_HASH,
        brokenAtSeq: entry.seq,
      };
    }
    const recomputed = computeAuditHash({
      seq: entry.seq,
      timestampUtc: entry.timestampUtc,
      actorRole: entry.actorRole,
      action: entry.action,
      entityId: entry.entityId,
      payloadHash: entry.payloadHash,
      prevHash: entry.prevHash,
    });
    if (recomputed !== entry.entryHash) {
      return {
        valid: false,
        length: chain.length,
        headHash: chain.length ? chain[chain.length - 1].entryHash : GENESIS_HASH,
        brokenAtSeq: entry.seq,
      };
    }
    expectedPrev = entry.entryHash;
  }
  return {
    valid: true,
    length: chain.length,
    headHash: chain.length ? chain[chain.length - 1].entryHash : GENESIS_HASH,
    brokenAtSeq: null,
  };
}

export interface FeatureFlag {
  key: string;
  description: string;
  enabled: boolean;
  rolloutPct: number;
  targetRoles: string[];
  updatedAtUtc: string;
}

export interface TraceSpan {
  traceId: string;
  spanId: string;
  operation: string;
  status: "OK" | "ERROR";
  durationMs: number;
  timestampUtc: string;
  attributes: Record<string, string | number | boolean>;
}

export function startTraceSpan(
  operation: string,
  attributes: Record<string, string | number | boolean>,
  incomingTraceId?: string,
) {
  const start = performance.now();
  const traceId = incomingTraceId || randomBytes(16).toString("hex");
  const spanId = randomBytes(8).toString("hex");
  return {
    traceId,
    spanId,
    finish(status: "OK" | "ERROR"): TraceSpan {
      return {
        traceId,
        spanId,
        operation,
        status,
        durationMs: Math.round((performance.now() - start) * 100) / 100,
        timestampUtc: nowUtc(),
        attributes,
      };
    },
  };
}
