"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Anchor } from "lucide-react";
import type { ReactNode } from "react";
import { useTrade, type Role } from "./TradeProvider";

interface ErpShellProps {
  breadcrumb: string;
  children: ReactNode;
  showReceipt?: boolean;
}

const NAV_ITEMS = [
  { href: "/", label: "Overview", badge: "LIVE", badgeClass: "label-primary" },
  { href: "/imports", label: "Import & Customs", badge: "MTMAR", badgeClass: "label-warning" },
  { href: "/b2b", label: "B2B Credit & Margin", badge: "HOLD", badgeClass: "label-danger" },
  { href: "/inventory", label: "Ledger & Replenish", badge: "SKU", badgeClass: "label-success" },
  { href: "/wms", label: "Hal Far WMS & RMA", badge: "WAVE", badgeClass: "label-info" },
  { href: "/governance", label: "Fraud, Flags & Audit", badge: "SHA", badgeClass: "label-primary" },
  { href: "/case-studies", label: "Case Studies & Video", badge: "90S", badgeClass: "label-success" },
];

export function ErpShell({ breadcrumb, children, showReceipt = true }: ErpShellProps) {
  const pathname = usePathname();
  const { snap, role, setRole, theme, cycleTheme, statusMsg, receipt } = useTrade();

  return (
    <>
      <a href="#main" className="skip-link">
        Skip to main content
      </a>

      <header className="navbar-material">
        <div className="navbar-inner">
          <Link href="/" className="brand-mark">
            <Anchor size={18} aria-hidden="true" />
            <span>SPORTSTRADE.OS</span>
          </Link>
          <nav aria-label="Primary navigation">
            <ul className="nav-controls">
              <li>
                <label htmlFor="role-switcher" className="sr-only">
                  Active RBAC Role
                </label>
                <select
                  id="role-switcher"
                  value={role}
                  onChange={(e) => setRole(e.target.value as Role)}
                  aria-label="Active RBAC demo role"
                >
                  <option value="admin">Role: admin</option>
                  <option value="buyer">Role: buyer</option>
                  <option value="retailer">Role: retailer</option>
                  <option value="warehouse">Role: warehouse</option>
                </select>
              </li>
              <li>
                <button type="button" onClick={cycleTheme} aria-label={`Theme: ${theme} (click to switch)`}>
                  Theme: {theme}
                </button>
              </li>
              <li>
                <a href="/api/v1/openapi.json">OpenAPI 3.1</a>
              </li>
              <li>
                <Link href="/login">Sign In</Link>
              </li>
            </ul>
          </nav>
        </div>
      </header>

      <div className="breadcrumb-bar">
        <div className="breadcrumb-inner">
          <div>
            <Link href="/" style={{ color: "var(--bs-primary)", fontWeight: 600, textDecoration: "none" }}>
              Home
            </Link>{" "}
            / <span>{breadcrumb}</span>
          </div>
          <div>
            <span className={`bs-label ${snap?.kpis.auditChainValid ? "label-success" : "label-warning"}`}>
              AUDIT: {snap?.kpis.auditChainValid ? "VERIFIED" : "CHECKING"}
            </span>
          </div>
        </div>
      </div>

      <div className="shell">
        <div className="erp-layout">
          <aside className="erp-sidebar" aria-label="ERP Module Navigation">
            <div className="sidebar-hdr">ERP &amp; WMS Modules</div>
            <ul className="sidebar-nav">
              {NAV_ITEMS.map((item) => {
                const active = pathname === item.href;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={active ? "active-link" : undefined}
                      aria-current={active ? "page" : undefined}
                    >
                      <span>{item.label}</span>
                      <span className={`bs-label ${item.badgeClass}`}>{item.badge}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </aside>

          <main id="main">
            {children}

            {showReceipt && (
              <div id="receipt-panel" className="bs-panel panel-info">
                <div className="bs-panel-heading">
                  <span>Live API Receipt &amp; RFC 7807 Inspector</span>
                  <span className="bs-label label-info">{statusMsg}</span>
                </div>
                <div className="bs-panel-body">
                  <pre className="receipt" aria-live="polite" tabIndex={0}>{receipt}</pre>
                </div>
              </div>
            )}
          </main>
        </div>
      </div>

      <footer>
        <div className="footer-inner">
          <div>
            <h3>SportsTrade OS</h3>
            <p>Bootstrap 3 &amp; Material ERP Classic UI over Next.js 16, TypeScript, Prisma/Postgres, and @saas/backbone.</p>
          </div>
          <div>
            <h3>Documentation &amp; API</h3>
            <a href="/api/v1/openapi.json">OpenAPI 3.1</a>
            <a href="/api/v1/observability">Observability</a>
            <Link href="/login">SaaS Auth</Link>
            <Link href="/account">Account</Link>
          </div>
          <div>
            <h3>Governance</h3>
            <Link href="/privacy">Privacy &amp; Cookies</Link>
            <Link href="/accessibility">Accessibility</Link>
          </div>
        </div>
      </footer>
    </>
  );
}
