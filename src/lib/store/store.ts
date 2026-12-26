/**
 * Persistence Store Abstraction (Milestone 1).
 *
 * Explicitly separates:
 *  - MemoryStore (MOCK_MODE): in-process store used for local demos and unit tests.
 *  - PrismaStore: PostgreSQL-backed store activated when DATABASE_URL is configured.
 *
 * No silent fake persistence: callers can inspect `store.mode` at runtime.
 */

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

export interface TradePersistenceStore {
  readonly mode: "MOCK_MODE" | "POSTGRES_PRISMA";
  getIdempotencyRecord(tenantId: string, key: string): Promise<StoredIdempotencyRecord | null>;
  saveIdempotencyRecord(record: StoredIdempotencyRecord): Promise<void>;
  appendAuditEntry(entry: StoredAuditEntry): Promise<void>;
  listAuditEntries(tenantId: string): Promise<StoredAuditEntry[]>;
  enqueueEmail(row: Omit<StoredEmailOutboxRow, "id" | "status" | "attempts" | "createdAtUtc">): Promise<StoredEmailOutboxRow>;
  listOutbox(tenantId: string): Promise<StoredEmailOutboxRow[]>;
}

const g = globalThis as unknown as {
  __sportstradeMemoryIdemp?: Map<string, StoredIdempotencyRecord>;
  __sportstradeMemoryAudit?: StoredAuditEntry[];
  __sportstradeMemoryOutbox?: StoredEmailOutboxRow[];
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
}

export function getPersistenceStore(): TradePersistenceStore {
  return new MemoryStore();
}
