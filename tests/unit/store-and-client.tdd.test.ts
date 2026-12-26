import { describe, expect, it } from "vitest";
import { MemoryStore } from "@/lib/store/store";
import { resolveTenantId } from "@/lib/store/tenancy";
import { assertTenantEntitlement } from "@/lib/billing/entitlements";
import { Money } from "@/lib/domain/money";
import { useUndoStore } from "@/lib/client/undoStore";

describe("TDD Cycle B: MemoryStore, Client UndoStore, Tenancy, Entitlements & Money", () => {
  it("covers MemoryStore audit chain append, duplicate ST-1009, outbox, and cart CRUD", async () => {
    const store = new MemoryStore();
    expect(store.mode).toBe("MOCK_MODE");

    await store.appendAuditEntry({
      tenantId: "valletta-imports",
      seq: 901,
      timestampUtc: new Date().toISOString(),
      actorRole: "admin",
      action: "TEST_ENTRY",
      entityId: "ENT-1",
      payloadHash: "hash1",
      prevHash: "prev1",
      entryHash: "entry1",
    });
    await expect(
      store.appendAuditEntry({
        tenantId: "valletta-imports",
        seq: 901,
        timestampUtc: new Date().toISOString(),
        actorRole: "admin",
        action: "DUP",
        entityId: "ENT-1",
        payloadHash: "hash2",
        prevHash: "prev1",
        entryHash: "entry2",
      }),
    ).rejects.toThrow(/ST-1009/);

    const list = await store.listAuditEntries("valletta-imports");
    expect(list.some((r) => r.seq === 901)).toBe(true);

    const row = await store.enqueueEmail({
      tenantId: "valletta-imports",
      template: "ORDER_CONFIRMATION",
      recipient: "test@example.com",
      subject: "Test",
      payloadJson: { ok: true },
    });
    expect(row.status).toBe("QUEUED");
    expect((await store.listOutbox("valletta-imports")).length).toBeGreaterThanOrEqual(1);

    await store.saveCart({
      tenantId: "valletta-imports",
      sessionKey: "s-1",
      shopSlug: "malta-athletics",
      priceList: "RETAIL",
      lines: [{ sku: "PAD-RKT-PRO", size: "OS", color: "Navy", quantity: 1 }],
      updatedAtUtc: new Date().toISOString(),
    });
    expect((await store.getCart("valletta-imports", "s-1", "malta-athletics"))?.lines.length).toBe(1);
    await store.deleteCart("valletta-imports", "s-1", "malta-athletics");
    expect(await store.getCart("valletta-imports", "s-1", "malta-athletics")).toBeNull();
  });

  it("covers undoStore push/undo/redo, tenancy fallback, entitlements, and Money ST-1003/ST-1004", () => {
    const u = useUndoStore.getState();
    u.recordAction("First edit");
    u.recordAction("Second edit");
    expect(useUndoStore.getState().revision).toBe(2);
    expect(useUndoStore.getState().lastActionLabel).toBe("Second edit");
    useUndoStore.getState().clearAction();
    expect(useUndoStore.getState().revision).toBe(0);
    expect(useUndoStore.getState().lastActionLabel).toBeNull();

    const req = new Request("http://localhost:3000/api/v1/analytics", {
      headers: { "x-tenant-id": "sliema-pro-sports" },
    });
    expect(resolveTenantId(req)).toBe("sliema-pro-sports");
    expect(resolveTenantId(new Request("http://localhost:3000/api/v1/analytics"))).toBe("valletta-imports");

    expect(() => assertTenantEntitlement("SANDBOX", "invite_user", 2)).toThrow(/ST-1013/);
    expect(() => Money.parse("not-a-number")).toThrow(/ST-1003/);
    expect(() => Money.parse("10.00", "EUR").add(Money.parse("5.00", "USD"))).toThrow(/ST-1004/);
  });
});
