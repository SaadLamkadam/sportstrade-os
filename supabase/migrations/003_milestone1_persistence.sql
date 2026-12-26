-- Milestone 1: Multi-tenant, Idempotency, Sessions, Append-Only Audit Chain,
-- Webhooks, Cart, and Transactional Email Outbox.

CREATE TABLE IF NOT EXISTS "Tenant" (
  "id" TEXT PRIMARY KEY,
  "slug" TEXT NOT NULL UNIQUE,
  "name" TEXT NOT NULL,
  "planTier" TEXT NOT NULL DEFAULT 'SANDBOX',
  "active" BOOLEAN NOT NULL DEFAULT TRUE,
  "createdAtUtc" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "IdempotencyRecord" (
  "id" TEXT PRIMARY KEY,
  "tenantId" TEXT NOT NULL DEFAULT 'valletta-imports',
  "key" TEXT NOT NULL,
  "method" TEXT NOT NULL,
  "path" TEXT NOT NULL,
  "requestHash" TEXT NOT NULL,
  "statusCode" INTEGER NOT NULL,
  "responseBody" JSONB NOT NULL,
  "expiresAtUtc" TIMESTAMPTZ NOT NULL,
  "createdAtUtc" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "IdempotencyRecord_tenantId_key_uq" UNIQUE ("tenantId", "key")
);

CREATE INDEX IF NOT EXISTS "IdempotencyRecord_expires_idx" ON "IdempotencyRecord" ("expiresAtUtc");

CREATE TABLE IF NOT EXISTS "SessionRecord" (
  "id" TEXT PRIMARY KEY,
  "tenantId" TEXT NOT NULL DEFAULT 'valletta-imports',
  "userId" TEXT NOT NULL,
  "role" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL UNIQUE,
  "authMode" TEXT NOT NULL,
  "expiresAtUtc" TIMESTAMPTZ NOT NULL,
  "createdAtUtc" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "AuditChainEntry" (
  "id" TEXT PRIMARY KEY,
  "tenantId" TEXT NOT NULL DEFAULT 'valletta-imports',
  "seq" INTEGER NOT NULL,
  "timestampUtc" TIMESTAMPTZ NOT NULL,
  "actorRole" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "entityId" TEXT NOT NULL,
  "payloadHash" TEXT NOT NULL,
  "prevHash" TEXT NOT NULL,
  "entryHash" TEXT NOT NULL UNIQUE,
  CONSTRAINT "AuditChainEntry_tenantId_seq_uq" UNIQUE ("tenantId", "seq")
);

CREATE TABLE IF NOT EXISTS "InventoryLedgerEvent" (
  "id" TEXT PRIMARY KEY,
  "idempotencyKey" TEXT NOT NULL UNIQUE,
  "payloadHash" TEXT NOT NULL,
  "eventType" TEXT NOT NULL,
  "quantityDelta" INTEGER NOT NULL,
  "reservedDelta" INTEGER NOT NULL DEFAULT 0,
  "allocatedDelta" INTEGER NOT NULL DEFAULT 0,
  "referenceId" TEXT NOT NULL,
  "actorRole" TEXT NOT NULL,
  "occurredAtUtc" TIMESTAMPTZ NOT NULL,
  "variantId" TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS "WebhookSubscription" (
  "id" TEXT PRIMARY KEY,
  "tenantId" TEXT NOT NULL DEFAULT 'valletta-imports',
  "targetUrl" TEXT NOT NULL,
  "secretHash" TEXT NOT NULL,
  "events" TEXT[] NOT NULL DEFAULT '{}',
  "active" BOOLEAN NOT NULL DEFAULT TRUE,
  "createdAtUtc" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "WebhookDelivery" (
  "id" TEXT PRIMARY KEY,
  "subscriptionId" TEXT NOT NULL REFERENCES "WebhookSubscription"("id") ON DELETE CASCADE,
  "eventType" TEXT NOT NULL,
  "payloadJson" JSONB NOT NULL,
  "signature" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "nextRetryAtUtc" TIMESTAMPTZ,
  "lastError" TEXT,
  "createdAtUtc" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "CartRecord" (
  "id" TEXT PRIMARY KEY,
  "tenantId" TEXT NOT NULL DEFAULT 'valletta-imports',
  "sessionKey" TEXT NOT NULL,
  "shopSlug" TEXT NOT NULL,
  "priceList" TEXT NOT NULL DEFAULT 'RETAIL',
  "linesJson" JSONB NOT NULL,
  "updatedAtUtc" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "CartRecord_tenant_session_shop_uq" UNIQUE ("tenantId", "sessionKey", "shopSlug")
);

CREATE TABLE IF NOT EXISTS "TransactionalEmailOutbox" (
  "id" TEXT PRIMARY KEY,
  "tenantId" TEXT NOT NULL DEFAULT 'valletta-imports',
  "template" TEXT NOT NULL,
  "recipient" TEXT NOT NULL,
  "subject" TEXT NOT NULL,
  "payloadJson" JSONB NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'QUEUED',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "createdAtUtc" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "sentAtUtc" TIMESTAMPTZ
);

-- Append-only enforcement trigger (ST-1009 invariant)
CREATE OR REPLACE FUNCTION reject_append_only_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'ST-1009: Table % is append-only; % is forbidden', TG_TABLE_NAME, TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS "trg_inventory_ledger_append_only" ON "InventoryLedgerEvent";
CREATE TRIGGER "trg_inventory_ledger_append_only"
BEFORE UPDATE OR DELETE ON "InventoryLedgerEvent"
FOR EACH ROW EXECUTE FUNCTION reject_append_only_mutation();

DROP TRIGGER IF EXISTS "trg_audit_chain_append_only" ON "AuditChainEntry";
CREATE TRIGGER "trg_audit_chain_append_only"
BEFORE UPDATE OR DELETE ON "AuditChainEntry"
FOR EACH ROW EXECUTE FUNCTION reject_append_only_mutation();

-- Multi-tenant Row Level Security (enabled; enforced when app sets app.tenant_id)
ALTER TABLE "IdempotencyRecord" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AuditChainEntry" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CartRecord" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "TransactionalEmailOutbox" ENABLE ROW LEVEL SECURITY;
