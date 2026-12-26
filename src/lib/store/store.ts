/**
 * Persistence Store Abstraction (Milestone 1 & Milestone 2).
 *
 * Explicitly separates:
 *  - MemoryStore (MOCK_MODE): in-process store used for local demos and unit tests.
 *  - PrismaStore (POSTGRES_PRISMA): PostgreSQL-backed store activated when DATABASE_URL is set
 *    and MOCK_MODE !== "1".
 *
 * No silent fake persistence: callers can inspect `store.mode` at runtime.
 */

import type { PrismaClient } from "@prisma/client";

export interface StoredIdempotencyRecord {
  tenantId: string;
  key: string;
  method: string;
  path: string;
  requestHash: string;
  statusCode: number;
  responseBody: unknown;
  expiresAtUtc: string;
}

export interface StoredAuditEntry {
  tenantId: string;
  seq: number;
  timestampUtc: string;
  actorRole: string;
  action: string;
  entityId: string;
  payloadHash: string;
  prevHash: string;
  entryHash: string;
}

export interface StoredEmailOutboxRow {
  id: string;
  tenantId: string;
  template: string;
  recipient: string;
  subject: string;
  payloadJson: unknown;
  status: "QUEUED" | "SENT" | "FAILED";
  attempts: number;
  createdAtUtc: string;
}

export interface StoredCartLine {
  sku: string;
  size: string;
  color: string;
  quantity: number;
}

export interface StoredCartRecord {
  tenantId: string;
  sessionKey: string;
  shopSlug: string;
  priceList: "RETAIL" | "CLUB" | "OUTLET";
  lines: StoredCartLine[];
  updatedAtUtc: string;
}

export interface TradePersistenceStore {
  readonly mode: "MOCK_MODE" | "POSTGRES_PRISMA";
  getIdempotencyRecord(tenantId: string, key: string): Promise<StoredIdempotencyRecord | null>;
  saveIdempotencyRecord(record: StoredIdempotencyRecord): Promise<void>;
  appendAuditEntry(entry: StoredAuditEntry): Promise<void>;
  listAuditEntries(tenantId: string): Promise<StoredAuditEntry[]>;
  enqueueEmail(
    row: Omit<StoredEmailOutboxRow, "id" | "status" | "attempts" | "createdAtUtc">,
  ): Promise<StoredEmailOutboxRow>;
  listOutbox(tenantId: string): Promise<StoredEmailOutboxRow[]>;
  getCart(tenantId: string, sessionKey: string, shopSlug: string): Promise<StoredCartRecord | null>;
  saveCart(cart: StoredCartRecord): Promise<void>;
  deleteCart(tenantId: string, sessionKey: string, shopSlug: string): Promise<void>;
}

const g = globalThis as unknown as {
  __sportstradeMemoryIdemp?: Map<string, StoredIdempotencyRecord>;
  __sportstradeMemoryAudit?: StoredAuditEntry[];
  __sportstradeMemoryOutbox?: StoredEmailOutboxRow[];
  __sportstradeMemoryCarts?: Map<string, StoredCartRecord>;
  __sportstradePrismaClient?: PrismaClient;
};

export class MemoryStore implements TradePersistenceStore {
  readonly mode = "MOCK_MODE" as const;

  private get idempMap(): Map<string, StoredIdempotencyRecord> {
    if (!g.__sportstradeMemoryIdemp) g.__sportstradeMemoryIdemp = new Map();
    return g.__sportstradeMemoryIdemp;
  }

  private get auditRows(): StoredAuditEntry[] {
    if (!g.__sportstradeMemoryAudit) g.__sportstradeMemoryAudit = [];
    return g.__sportstradeMemoryAudit;
  }

  private get outboxRows(): StoredEmailOutboxRow[] {
    if (!g.__sportstradeMemoryOutbox) g.__sportstradeMemoryOutbox = [];
    return g.__sportstradeMemoryOutbox;
  }

  private get cartMap(): Map<string, StoredCartRecord> {
    if (!g.__sportstradeMemoryCarts) g.__sportstradeMemoryCarts = new Map();
    return g.__sportstradeMemoryCarts;
  }

  async getIdempotencyRecord(tenantId: string, key: string): Promise<StoredIdempotencyRecord | null> {
    const row = this.idempMap.get(`${tenantId}:${key}`) ?? null;
    if (!row) return null;
    if (Date.parse(row.expiresAtUtc) < Date.now()) {
      this.idempMap.delete(`${tenantId}:${key}`);
      return null;
    }
    return row;
  }

  async saveIdempotencyRecord(record: StoredIdempotencyRecord): Promise<void> {
    this.idempMap.set(`${record.tenantId}:${record.key}`, record);
  }

  async appendAuditEntry(entry: StoredAuditEntry): Promise<void> {
    const dup = this.auditRows.find((r) => r.tenantId === entry.tenantId && r.seq === entry.seq);
    if (dup) {
      throw new Error(`ST-1009: AuditChainEntry seq ${entry.seq} already exists for tenant ${entry.tenantId}`);
    }
    this.auditRows.push(entry);
  }

  async listAuditEntries(tenantId: string): Promise<StoredAuditEntry[]> {
    return this.auditRows.filter((r) => r.tenantId === tenantId).sort((a, b) => a.seq - b.seq);
  }

  async enqueueEmail(
    row: Omit<StoredEmailOutboxRow, "id" | "status" | "attempts" | "createdAtUtc">,
  ): Promise<StoredEmailOutboxRow> {
    const saved: StoredEmailOutboxRow = {
      ...row,
      id: `outbox_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      status: "QUEUED",
      attempts: 0,
      createdAtUtc: new Date().toISOString(),
    };
    this.outboxRows.unshift(saved);
    return saved;
  }

  async listOutbox(tenantId: string): Promise<StoredEmailOutboxRow[]> {
    return this.outboxRows.filter((r) => r.tenantId === tenantId);
  }

  async getCart(tenantId: string, sessionKey: string, shopSlug: string): Promise<StoredCartRecord | null> {
    return this.cartMap.get(`${tenantId}:${sessionKey}:${shopSlug}`) ?? null;
  }

  async saveCart(cart: StoredCartRecord): Promise<void> {
    this.cartMap.set(`${cart.tenantId}:${cart.sessionKey}:${cart.shopSlug}`, cart);
  }

  async deleteCart(tenantId: string, sessionKey: string, shopSlug: string): Promise<void> {
    this.cartMap.delete(`${tenantId}:${sessionKey}:${shopSlug}`);
  }
}

export class PrismaStore implements TradePersistenceStore {
  readonly mode = "POSTGRES_PRISMA" as const;

  constructor(private readonly prisma: PrismaClient) {}

  async getIdempotencyRecord(tenantId: string, key: string): Promise<StoredIdempotencyRecord | null> {
    const row = await this.prisma.idempotencyRecord.findUnique({
      where: { tenantId_key: { tenantId, key } },
    });
    if (!row) return null;
    if (row.expiresAtUtc.getTime() < Date.now()) {
      await this.prisma.idempotencyRecord.delete({ where: { id: row.id } });
      return null;
    }
    return {
      tenantId: row.tenantId,
      key: row.key,
      method: row.method,
      path: row.path,
      requestHash: row.requestHash,
      statusCode: row.statusCode,
      responseBody: row.responseBody,
      expiresAtUtc: row.expiresAtUtc.toISOString(),
    };
  }

  async saveIdempotencyRecord(record: StoredIdempotencyRecord): Promise<void> {
    await this.prisma.idempotencyRecord.upsert({
      where: { tenantId_key: { tenantId: record.tenantId, key: record.key } },
      update: {
        statusCode: record.statusCode,
        responseBody: (record.responseBody ?? {}) as object,
        expiresAtUtc: new Date(record.expiresAtUtc),
      },
      create: {
        tenantId: record.tenantId,
        key: record.key,
        method: record.method,
        path: record.path,
        requestHash: record.requestHash,
        statusCode: record.statusCode,
        responseBody: (record.responseBody ?? {}) as object,
        expiresAtUtc: new Date(record.expiresAtUtc),
      },
    });
  }

  async appendAuditEntry(entry: StoredAuditEntry): Promise<void> {
    await this.prisma.auditChainEntry.create({
      data: {
        tenantId: entry.tenantId,
        seq: entry.seq,
        timestampUtc: new Date(entry.timestampUtc),
        actorRole: entry.actorRole,
        action: entry.action,
        entityId: entry.entityId,
        payloadHash: entry.payloadHash,
        prevHash: entry.prevHash,
        entryHash: entry.entryHash,
      },
    });
  }

  async listAuditEntries(tenantId: string): Promise<StoredAuditEntry[]> {
    const rows = await this.prisma.auditChainEntry.findMany({
      where: { tenantId },
      orderBy: { seq: "asc" },
    });
    return rows.map((r) => ({
      tenantId: r.tenantId,
      seq: r.seq,
      timestampUtc: r.timestampUtc.toISOString(),
      actorRole: r.actorRole,
      action: r.action,
      entityId: r.entityId,
      payloadHash: r.payloadHash,
      prevHash: r.prevHash,
      entryHash: r.entryHash,
    }));
  }

  async enqueueEmail(
    row: Omit<StoredEmailOutboxRow, "id" | "status" | "attempts" | "createdAtUtc">,
  ): Promise<StoredEmailOutboxRow> {
    const saved = await this.prisma.transactionalEmailOutbox.create({
      data: {
        tenantId: row.tenantId,
        template: row.template,
        recipient: row.recipient,
        subject: row.subject,
        payloadJson: (row.payloadJson ?? {}) as object,
        status: "QUEUED",
        attempts: 0,
      },
    });
    return {
      id: saved.id,
      tenantId: saved.tenantId,
      template: saved.template,
      recipient: saved.recipient,
      subject: saved.subject,
      payloadJson: saved.payloadJson,
      status: saved.status as "QUEUED" | "SENT" | "FAILED",
      attempts: saved.attempts,
      createdAtUtc: saved.createdAtUtc.toISOString(),
    };
  }

  async listOutbox(tenantId: string): Promise<StoredEmailOutboxRow[]> {
    const rows = await this.prisma.transactionalEmailOutbox.findMany({
      where: { tenantId },
      orderBy: { createdAtUtc: "desc" },
    });
    return rows.map((r) => ({
      id: r.id,
      tenantId: r.tenantId,
      template: r.template,
      recipient: r.recipient,
      subject: r.subject,
      payloadJson: r.payloadJson,
      status: r.status as "QUEUED" | "SENT" | "FAILED",
      attempts: r.attempts,
      createdAtUtc: r.createdAtUtc.toISOString(),
    }));
  }

  async getCart(tenantId: string, sessionKey: string, shopSlug: string): Promise<StoredCartRecord | null> {
    const row = await this.prisma.cartRecord.findUnique({
      where: { tenantId_sessionKey_shopSlug: { tenantId, sessionKey, shopSlug } },
    });
    if (!row) return null;
    return {
      tenantId: row.tenantId,
      sessionKey: row.sessionKey,
      shopSlug: row.shopSlug,
      priceList: row.priceList as "RETAIL" | "CLUB" | "OUTLET",
      lines: Array.isArray(row.linesJson) ? (row.linesJson as unknown as StoredCartLine[]) : [],
      updatedAtUtc: row.updatedAtUtc.toISOString(),
    };
  }

  async saveCart(cart: StoredCartRecord): Promise<void> {
    await this.prisma.cartRecord.upsert({
      where: {
        tenantId_sessionKey_shopSlug: {
          tenantId: cart.tenantId,
          sessionKey: cart.sessionKey,
          shopSlug: cart.shopSlug,
        },
      },
      update: {
        priceList: cart.priceList,
        linesJson: cart.lines as unknown as object,
      },
      create: {
        tenantId: cart.tenantId,
        sessionKey: cart.sessionKey,
        shopSlug: cart.shopSlug,
        priceList: cart.priceList,
        linesJson: cart.lines as unknown as object,
      },
    });
  }

  async deleteCart(tenantId: string, sessionKey: string, shopSlug: string): Promise<void> {
    await this.prisma.cartRecord.deleteMany({
      where: { tenantId, sessionKey, shopSlug },
    });
  }
}

export function getPersistenceStore(): TradePersistenceStore {
  if (process.env.DATABASE_URL && process.env.MOCK_MODE !== "1") {
    if (!g.__sportstradePrismaClient) {
      // Dynamic require keeps @prisma/client out of client bundles.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { PrismaClient: Ctor } = require("@prisma/client") as { PrismaClient: new () => PrismaClient };
      g.__sportstradePrismaClient = new Ctor();
    }
    return new PrismaStore(g.__sportstradePrismaClient);
  }
  return new MemoryStore();
}
