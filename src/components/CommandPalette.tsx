"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import { useTrade } from "./TradeProvider";

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

const PAGES = [
  { label: "Overview Dashboard", href: "/", group: "Pages" },
  { label: "Shops & Storefronts Studio", href: "/shops", group: "Pages" },
  { label: "Omnichannel Orders & Invoicing", href: "/orders", group: "Pages" },
  { label: "Incoming Ships & Customs", href: "/imports", group: "Pages" },
  { label: "Wholesale Orders & Credit", href: "/b2b", group: "Pages" },
  { label: "Stock by Size & Reorders", href: "/inventory", group: "Pages" },
  { label: "Warehouse Picking & Returns", href: "/wms", group: "Pages" },
  { label: "Scenario Engine Builder", href: "/scenarios", group: "Pages" },
  { label: "Verification Lab & Probes", href: "/usability-lab", group: "Pages" },
  { label: "Order Safety & Activity Log", href: "/governance", group: "Pages" },
  { label: "Integrations & EDI Adapters", href: "/integrations", group: "Pages" },
  { label: "Pricing & Plans", href: "/pricing", group: "Pages" },
  { label: "Create Account (Sign Up)", href: "/signup", group: "Pages" },
  { label: "Support & Incident Operations", href: "/support", group: "Pages" },
  { label: "Terms of Use", href: "/terms", group: "Pages" },
  { label: "Results & 90s Video", href: "/case-studies", group: "Pages" },
];

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const router = useRouter();
  const { snap, callApi, undoLastAction, setRole } = useTrade();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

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
        aria-label="Global Command Palette"
        onClick={(e) => e.stopPropagation()}
      >
        <Command label="Search SportsTrade OS">
          <Command.Input autoFocus placeholder="Jump to any page, shop, product, or action..." />
          <Command.List>
            <Command.Empty className="p-3 text-center text-body-secondary small">
              No matching command found.
            </Command.Empty>

            <Command.Group heading="Workspace Pages">
              {PAGES.map((p) => (
                <Command.Item key={p.href} value={p.label} onSelect={() => go(p.href)}>
                  <span>{p.label}</span>
                  <span className="small text-body-secondary num">{p.href}</span>
                </Command.Item>
              ))}
            </Command.Group>

            {(snap?.shops?.length ?? 0) > 0 && (
              <Command.Group heading="Live Storefronts">
                {(snap?.shops ?? []).map((shop) => (
                  <Command.Item
                    key={shop.slug}
                    value={`Storefront ${shop.name} ${shop.channel}`}
                    onSelect={() => go(`/store/${shop.slug}`)}
                  >
                    <span>{shop.name}</span>
                    <span className="small text-body-secondary">{shop.channel}</span>
                  </Command.Item>
                ))}
              </Command.Group>
            )}

            <Command.Group heading="Quick Actions">
              <Command.Item
                value="Verify activity log audit chain"
                onSelect={() => {
                  onClose();
                  void callApi("Verify activity log", "/api/v1/audit/verify");
                }}
              >
                <span>Verify Activity Log</span>
                <span className="small text-body-secondary">Audit</span>
              </Command.Item>
              <Command.Item
                value="Undo last change restore checkpoint"
                onSelect={() => {
                  onClose();
                  void undoLastAction();
                }}
              >
                <span>Undo Last Change</span>
                <span className="small text-body-secondary">Ctrl+Z</span>
              </Command.Item>
              <Command.Item
                value="Switch role Manager Admin"
                onSelect={() => {
                  setRole("admin");
                  onClose();
                }}
              >
                <span>Switch Role: Manager (Admin)</span>
                <span className="small text-body-secondary">RBAC</span>
              </Command.Item>
              <Command.Item
                value="Switch role Retail Shop"
                onSelect={() => {
                  setRole("retailer");
                  onClose();
                }}
              >
                <span>Switch Role: Retail Shop</span>
                <span className="small text-body-secondary">RBAC</span>
              </Command.Item>
            </Command.Group>
          </Command.List>
        </Command>
      </div>
    </div>
  );
}
