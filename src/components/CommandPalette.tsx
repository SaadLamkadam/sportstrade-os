"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import { useTrade } from "./TradeProvider";
import { searchEnterpriseIndex, type SearchIndexEntry } from "@/lib/oss/fuzzySearch";

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

const PAGES: Array<{ label: string; href: string }> = [
  { label: "Overview dashboard", href: "/" },
  { label: "Shops and storefronts", href: "/shops" },
  { label: "Orders and invoicing", href: "/orders" },
  { label: "Incoming ships and landed costs", href: "/imports" },
  { label: "Wholesale quotes and credit", href: "/b2b" },
  { label: "Stock by size and reorders", href: "/inventory" },
  { label: "Picking, mobile scan and returns", href: "/wms" },
  { label: "Scenario builder (simulation)", href: "/scenarios" },
  { label: "Verification lab and SUS worksheet", href: "/usability-lab" },
  { label: "Order safety and audit log", href: "/governance" },
  { label: "Integrations and EDI adapters", href: "/integrations" },
  { label: "Pricing and trial", href: "/pricing" },
  { label: "Create account (sign up)", href: "/signup" },
  { label: "Support and incident operations", href: "/support" },
  { label: "Terms of use", href: "/terms" },
  { label: "Simulation benchmarks and video", href: "/case-studies" },
];

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const router = useRouter();
  const { snap, callApi, undoLastAction, setRole } = useTrade();
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const entityEntries = useMemo<SearchIndexEntry[]>(() => {
    if (!snap) return [];
    const seenSkus = new Set<string>();
    const skuEntries: SearchIndexEntry[] = [];
    for (const v of snap.inventory) {
      const key = `${v.sku}-${v.size}`;
      if (seenSkus.has(key)) continue;
      seenSkus.add(key);
      skuEntries.push({
        id: `sku-${key}`,
        entity: "sku",
        code: v.sku,
        title: `${v.title} (${v.size})`,
        subtitle: `${v.warehouseBin} | ${v.available} available`,
        href: "/inventory",
      });
    }
    return [
      ...skuEntries,
      ...snap.orders.map((o) => ({
        id: `ord-${o.id}`,
        entity: "order" as const,
        code: o.id,
        title: o.customerName,
        subtitle: `${o.status} | EUR ${o.totalIncVatEur}`,
        href: `/orders/${o.id}`,
      })),
      ...(snap.customers ?? []).map((c) => ({
        id: `cust-${c.accountCode}`,
        entity: "customer" as const,
        code: c.accountCode,
        title: c.name,
        subtitle: `${c.segment} | ${c.country}`,
        href: "/b2b",
      })),
      ...(snap.purchaseOrders ?? []).map((p) => ({
        id: `po-${p.id}`,
        entity: "po" as const,
        code: p.id,
        title: `PO ${p.supplierCode}`,
        subtitle: `${p.status} | ${p.dockDoor}`,
        href: "/imports",
      })),
      ...snap.containers.map((c) => ({
        id: `cnt-${c.containerNo}`,
        entity: "container" as const,
        code: c.containerNo,
        title: c.vessel,
        subtitle: c.originPort,
        href: "/imports",
      })),
      ...snap.shops.map((sh) => ({
        id: `shop-${sh.slug}`,
        entity: "shop" as const,
        code: sh.slug,
        title: sh.name,
        subtitle: sh.channel,
        href: `/store/${sh.slug}`,
      })),
      ...(snap.rmas ?? []).map((r) => ({
        id: `rma-${r.id}`,
        entity: "rma" as const,
        code: r.id,
        title: `${r.orderId} (${r.sku})`,
        subtitle: r.status,
        href: "/wms",
      })),
    ];
  }, [snap]);

  const entityResults = useMemo(
    () => searchEnterpriseIndex(entityEntries, query, 14),
    [entityEntries, query],
  );

  if (!open) return null;

  const go = (href: string) => {
    onClose();
    router.push(href);
  };

  return (
    <div className="st-cmdk-backdrop" onClick={onClose}>
      <div
        className="st-cmdk-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Global search palette"
        onClick={(e) => e.stopPropagation()}
      >
        <Command label="Search SportsTrade OS" shouldFilter={false}>
          <Command.Input
            autoFocus
            value={query}
            onValueChange={setQuery}
            placeholder="Search SKUs, orders, customers, POs, containers, shops, RMAs..."
          />
          <Command.List>
            {entityResults.length === 0 && (
              <div className="p-3 text-center text-body-secondary small">
                No matching SKUs, orders, customers, POs, containers, shops, or RMAs.
              </div>
            )}

            <Command.Group heading="Workspace entities (7 families indexed)">
              {entityResults.map((item) => (
                <Command.Item
                  key={item.id}
                  value={`${item.entity} ${item.code} ${item.title}`}
                  onSelect={() => go(item.href)}
                >
                  <span>
                    <span className="st-status st-tone-neutral me-2 text-uppercase">{item.entity}</span>
                    <strong className="num me-2">{item.code}</strong>
                    <span>{item.title}</span>
                  </span>
                  <span className="small text-body-secondary">{item.subtitle}</span>
                </Command.Item>
              ))}
            </Command.Group>

            {!query.trim() && (
              <Command.Group heading="Workspace pages">
                {PAGES.slice(0, 8).map((p) => (
                  <Command.Item key={p.href} value={p.label} onSelect={() => go(p.href)}>
                    <span>{p.label}</span>
                    <span className="small text-body-secondary num">{p.href}</span>
                  </Command.Item>
                ))}
              </Command.Group>
            )}

            <Command.Group heading="Quick actions">
              <Command.Item
                value="Verify audit chain"
                onSelect={() => {
                  onClose();
                  void callApi("Verify audit chain", "/api/v1/audit/verify");
                }}
              >
                <span>Verify audit chain</span>
                <span className="small text-body-secondary">Audit</span>
              </Command.Item>
              <Command.Item
                value="Undo last change"
                onSelect={() => {
                  onClose();
                  void undoLastAction();
                }}
              >
                <span>Undo last change</span>
                <span className="small text-body-secondary">Ctrl+Z</span>
              </Command.Item>
              <Command.Item
                value="Switch role manager admin"
                onSelect={() => {
                  setRole("admin");
                  onClose();
                }}
              >
                <span>Switch role: Manager (Admin)</span>
                <span className="small text-body-secondary">RBAC</span>
              </Command.Item>
              <Command.Item
                value="Switch role retail shop"
                onSelect={() => {
                  setRole("retailer");
                  onClose();
                }}
              >
                <span>Switch role: Retail Shop</span>
                <span className="small text-body-secondary">RBAC</span>
              </Command.Item>
            </Command.Group>
          </Command.List>
        </Command>
      </div>
    </div>
  );
}
