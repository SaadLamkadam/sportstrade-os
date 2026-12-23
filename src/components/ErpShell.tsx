"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Ship,
  Store,
  Boxes,
  Truck,
  ShieldCheck,
  PlayCircle,
  Anchor,
} from "lucide-react";
import type { ReactNode } from "react";
import { useTrade, type Role } from "./TradeProvider";

interface ErpShellProps {
  breadcrumb: string;
  children: ReactNode;
  showReceipt?: boolean;
}

export function ErpShell({ breadcrumb, children, showReceipt = true }: ErpShellProps) {
  const pathname = usePathname();
  const { role, setRole, theme, cycleTheme, statusMsg, receipt } = useTrade();

  const navGroups = [
    {
      label: "Daily Work",
      items: [
        { href: "/", label: "Overview", icon: LayoutDashboard },
        { href: "/imports", label: "Incoming Ships", icon: Ship },
        { href: "/b2b", label: "Wholesale & Credit", icon: Store },
      ],
    },
    {
      label: "Warehouse",
      items: [
        { href: "/inventory", label: "Stock by Size", icon: Boxes },
        { href: "/wms", label: "Picking & Returns", icon: Truck },
      ],
    },
    {
      label: "Safety & Proof",
      items: [
        { href: "/governance", label: "Order Safety & Log", icon: ShieldCheck },
        { href: "/case-studies", label: "Results & Video", icon: PlayCircle },
      ],
    },
  ];

  return (
    <>
      <a href="#main" className="skip-link">
        Skip to main content
      </a>

      <div className="vx-shell">
        <aside className="vx-sidebar" aria-label="Main menu">
          <Link href="/" className="vx-brand">
            <span className="vx-brand-icon" aria-hidden="true">
              <Anchor size={18} />
            </span>
            <span>SportsTrade</span>
          </Link>

          <nav aria-label="Workspace pages">
            {navGroups.map((group) => (
              <div key={group.label} style={{ marginBottom: "1rem" }}>
                <div className="vx-nav-group">{group.label}</div>
                <ul className="vx-nav-list">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = pathname === item.href;
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          className="vx-nav-link"
                          aria-current={active ? "page" : undefined}
                        >
                          <Icon size={18} aria-hidden="true" />
                          <span>{item.label}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>
        </aside>

        <div className="vx-main-col">
          <header className="vx-topbar">
            <div className="vx-crumb">
              <Link href="/">Home</Link>
              <span aria-hidden="true">/</span>
              <span>{breadcrumb}</span>
            </div>

            <div className="vx-topbar-actions">
              <label htmlFor="role-switcher" className="sr-only">
                Choose who you are viewing as
              </label>
              <select
                id="role-switcher"
                className="vx-select"
                value={role}
                onChange={(e) => setRole(e.target.value as Role)}
                aria-label="Viewing role"
              >
                <option value="admin">View: Manager (Admin)</option>
                <option value="buyer">View: Import Buyer</option>
                <option value="retailer">View: Retail Shop</option>
                <option value="warehouse">View: Warehouse Staff</option>
              </select>

              <button
                type="button"
                className="vx-btn"
                onClick={cycleTheme}
                aria-label={`Theme: ${theme} (click to switch)`}
              >
                Theme: {theme}
              </button>

              <Link href="/login" className="vx-btn">
                Sign In
              </Link>
            </div>
          </header>

          <main id="main">
            {children}

            {showReceipt && (
              <details id="receipt-panel" style={{ marginTop: "1.25rem" }}>
                <summary>For Engineers: Technical API Receipt</summary>
                <div style={{ paddingBottom: "0.75rem" }}>
                  <p style={{ fontSize: "0.86rem", marginBottom: "0.4rem" }}>{statusMsg}</p>
                  <pre className="receipt" aria-live="polite" tabIndex={0}>
                    {receipt}
                  </pre>
                </div>
              </details>
            )}
          </main>

          <footer className="vx-footer">
            <div>
              <h2>SportsTrade Malta (Sample Data)</h2>
              <span>Valletta Athletic Imports Ltd · All names and numbers are synthetic.</span>
            </div>
            <div>
              <a href="/api/v1/openapi.json">API Spec</a>
              <Link href="/privacy">Privacy</Link>
              <Link href="/accessibility">Accessibility</Link>
            </div>
          </footer>
        </div>
      </div>
    </>
  );
}
