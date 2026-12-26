"use client";

import { useEffect, useState, type ReactNode } from "react";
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
  Menu,
  HelpCircle,
  Terminal,
  UserCheck,
  ShoppingBag,
  ClipboardList,
  FlaskConical,
  Gauge,
  Search,
  Undo2,
} from "lucide-react";
import { useTrade, type Role } from "./TradeProvider";
import { CommandPalette } from "./CommandPalette";
import { KeyboardShortcuts } from "./KeyboardShortcuts";
import { UsabilityTelemetry } from "./UsabilityTelemetry";
import { getProblemCopy } from "@/lib/domain/problemCopy";

interface ErpShellProps {
  breadcrumb: string;
  children: ReactNode;
  showReceipt?: boolean;
}

const ROLE_LABELS: Record<Role, string> = {
  admin: "Manager (Admin)",
  buyer: "Import Buyer",
  retailer: "Retail Shop",
  warehouse: "Warehouse Staff",
};

export function ErpShell({ breadcrumb, children, showReceipt = true }: ErpShellProps) {
  const pathname = usePathname();
  const { snap, role, sessionInfo, setRole, signOut, theme, cycleTheme, statusMsg, receipt, undoLastAction } = useTrade();
  const [toastOpen, setToastOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [cmdkOpen, setCmdkOpen] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute("data-bs-theme", theme === "dark" ? "dark" : "light");
  }, [theme]);

  useEffect(() => {
    if (!statusMsg || statusMsg.includes("Ready")) return;
    setToastOpen(true);
    const timer = setTimeout(() => setToastOpen(false), 4500);
    return () => clearTimeout(timer);
  }, [statusMsg]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdkOpen((v) => !v);
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z" && !e.shiftKey) {
        const tag = (e.target as HTMLElement | null)?.tagName ?? "";
        if (tag !== "INPUT" && tag !== "TEXTAREA" && snap?.undoAvailable) {
          e.preventDefault();
          void undoLastAction();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [snap?.undoAvailable, undoLastAction]);

  const navGroups = [
    {
      label: "Daily Work",
      items: [
        { href: "/", label: "Overview", icon: LayoutDashboard },
        { href: "/shops", label: "Shops & Storefronts", icon: ShoppingBag },
        { href: "/pos", label: "Outlet & Store POS", icon: Store },
        { href: "/orders", label: "Orders & Invoicing", icon: ClipboardList },
        { href: "/track", label: "Order Tracking & RMA", icon: Search },
        { href: "/imports", label: "Incoming Ships", icon: Ship },
        { href: "/b2b", label: "Wholesale & Credit", icon: Store },
        { href: "/finance", label: "Finance & Promos", icon: ClipboardList },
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
      label: "Labs & Proof",
      items: [
        { href: "/scenarios", label: "Scenario Builder", icon: FlaskConical },
        { href: "/analytics", label: "Operator Analytics", icon: Gauge },
        { href: "/usability-lab", label: "Verification Lab", icon: Gauge },
        { href: "/governance", label: "Order Safety & Log", icon: ShieldCheck },
        { href: "/integrations", label: "Integrations & EDI", icon: Terminal },
        { href: "/pricing", label: "Pricing & Plans", icon: ShoppingBag },
        { href: "/case-studies", label: "Results & Video", icon: PlayCircle },
      ],
    },
  ];

  const renderNav = () => (
    <nav aria-label="Workspace pages">
      {navGroups.map((group) => (
        <div key={group.label} className="mb-3">
          <div className="st-nav-heading">{group.label}</div>
          <ul className="nav flex-column gap-1 px-2">
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href || (item.href === "/shops" && pathname.startsWith("/store/"));
              return (
                <li key={item.href} className="nav-item">
                  <Link
                    href={item.href}
                    className={`st-nav-link ${active ? "active" : ""}`}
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
  );

  return (
    <>
      <UsabilityTelemetry />
      <CommandPalette open={cmdkOpen} onClose={() => setCmdkOpen(false)} />
      <KeyboardShortcuts
        onOpenSearch={() => setCmdkOpen(true)}
        onUndo={() => void undoLastAction()}
        undoAvailable={Boolean(snap?.undoAvailable)}
      />

      <a href="#main" className="skip-link">
        Skip to main content
      </a>

      <div className="st-shell">
        <aside className="st-sidebar d-none d-lg-flex flex-column py-3" aria-label="Main menu">
          <div className="px-3 mb-4">
            <Link href="/" className="st-brand">
              <span className="st-brand-mark" aria-hidden="true">
                <Anchor size={18} />
              </span>
              <span>SportsTrade</span>
            </Link>
          </div>
          {renderNav()}
          <div className="mt-auto px-3 pt-3 st-sidebar-footer small">
            <div className="fw-semibold text-white">Malta EU Trade Hub</div>
            <div className="st-mono">Synthetic Demo</div>
          </div>
        </aside>

        <div
          className="offcanvas offcanvas-start"
          tabIndex={-1}
          id="mobileNavDrawer"
          aria-labelledby="mobileNavDrawerLabel"
          style={{ backgroundColor: "var(--st-sidebar-bg)", color: "var(--st-sidebar-fg)" }}
        >
          <div className="offcanvas-header" style={{ borderBottom: "1px solid var(--st-sidebar-border)" }}>
            <h2 className="offcanvas-title h5 mb-0 text-white" id="mobileNavDrawerLabel">
              SportsTrade Menu
            </h2>
            <button
              type="button"
              className="btn-close btn-close-white"
              data-bs-dismiss="offcanvas"
              aria-label="Close navigation menu"
            />
          </div>
          <div className="offcanvas-body px-0">{renderNav()}</div>
        </div>

        <div className="st-main-col">
          <div className="st-demo-banner d-flex flex-wrap justify-content-between align-items-center gap-2" role="note">
            <span>
              <strong>Demo sandbox:</strong> Synthetic sample data for Valletta Athletic Imports Ltd. Not a live commercial store.
            </span>
            <span className="d-inline-flex flex-wrap gap-3">
              <Link href="/pricing" className="text-decoration-none fw-semibold">Pricing &amp; trial</Link>
              <Link href="/support" className="text-decoration-none fw-semibold">Support</Link>
              <Link href="/terms" className="text-decoration-none fw-semibold">Legal &amp; terms</Link>
            </span>
          </div>
          <header className="st-topbar navbar navbar-expand-lg">
            <div className="d-flex align-items-center gap-2">
              <button
                type="button"
                className="btn btn-outline-secondary d-lg-none"
                data-bs-toggle="offcanvas"
                data-bs-target="#mobileNavDrawer"
                aria-controls="mobileNavDrawer"
                aria-label="Open navigation menu"
              >
                <Menu size={18} aria-hidden="true" />
              </button>

              <nav aria-label="breadcrumb">
                <ol className="breadcrumb mb-0 align-items-center">
                  <li className="breadcrumb-item">
                    <Link href="/" className="text-decoration-none">
                      Home
                    </Link>
                  </li>
                  <li className="breadcrumb-item active" aria-current="page">
                    {breadcrumb}
                  </li>
                </ol>
              </nav>
            </div>

            <div className="ms-auto d-flex flex-wrap align-items-center gap-2">
              <button
                type="button"
                className="btn btn-outline-secondary"
                onClick={() => setCmdkOpen(true)}
                aria-label="Find (Cmd+K) - open global search palette"
              >
                <Search size={16} aria-hidden="true" />
                <span className="d-none d-xl-inline">Find (Cmd+K)</span>
              </button>

              {snap?.undoAvailable && (
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  onClick={() => void undoLastAction()}
                  aria-label="Undo last change"
                >
                  <Undo2 size={16} aria-hidden="true" />
                  <span className="d-none d-md-inline">Undo</span>
                </button>
              )}

              <div className="dropdown">
                <button
                  type="button"
                  id="role-dropdown-btn"
                  data-testid="role-switcher-btn"
                  className="btn btn-outline-secondary dropdown-toggle"
                  data-bs-toggle="dropdown"
                  aria-expanded="false"
                  aria-label={`Viewing role: ${ROLE_LABELS[role]}`}
                >
                  <UserCheck size={16} aria-hidden="true" />
                  <span className="d-none d-sm-inline">{ROLE_LABELS[role]}</span>
                </button>
                <ul className="dropdown-menu dropdown-menu-end shadow-sm">
                  {(Object.keys(ROLE_LABELS) as Role[]).map((r) => (
                    <li key={r}>
                      <button
                        type="button"
                        data-role={r}
                        className={`dropdown-item ${role === r ? "active" : ""}`}
                        onClick={() => setRole(r)}
                      >
                        {ROLE_LABELS[r]}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                className="btn btn-outline-secondary"
                onClick={() => setGuideOpen(true)}
              >
                <HelpCircle size={16} aria-hidden="true" />
                <span className="d-none d-md-inline">Quick guide</span>
              </button>

              {showReceipt && (
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  data-bs-toggle="offcanvas"
                  data-bs-target="#apiReceiptDrawer"
                  aria-controls="apiReceiptDrawer"
                >
                  <Terminal size={16} aria-hidden="true" />
                  <span className="d-none d-md-inline">API log</span>
                </button>
              )}

              <button
                type="button"
                className="btn btn-outline-secondary"
                onClick={cycleTheme}
                aria-label={`Theme: ${theme} (click to switch)`}
              >
                Theme: {theme}
              </button>

              {sessionInfo?.authMode === "registered_account" ? (
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  onClick={() => void signOut()}
                >
                  Sign Out ({sessionInfo.displayName})
                </button>
              ) : (
                <>
                  <Link href="/signup" className="btn btn-outline-secondary d-none d-md-inline-flex">
                    Start trial
                  </Link>
                  <Link href="/login" className="btn btn-outline-secondary">
                    Sign in
                  </Link>
                </>
              )}
            </div>
          </header>

          <main id="main" className="container-fluid px-3 px-lg-4 py-3 flex-grow-1">
            {(() => {
              const codeMatch = receipt?.match(/"code"\s*:\s*"(ST-\d+)"/)?.[1];
              if (!codeMatch) return null;
              const copy = getProblemCopy(codeMatch);
              return (
                <div className="alert alert-warning mb-3 d-flex flex-wrap justify-content-between align-items-center gap-2" role="alert">
                  <div>
                    <strong>{copy.title} ({codeMatch}):</strong> {copy.plainMessage} {copy.nextAction}
                  </div>
                  {copy.actionHref && (
                    <Link href={copy.actionHref} className="btn btn-outline-secondary btn-sm">
                      Open page
                    </Link>
                  )}
                </div>
              );
            })()}
            {children}
          </main>

          <footer className="st-footer mt-auto">
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3">
              <div>
                <h2 className="h6 mb-1">SportsTrade Malta (Sample Data)</h2>
                <div className="small text-body-secondary">
                  Valletta Athletic Imports Ltd. All names and numbers are synthetic.
                </div>
              </div>
              <div className="d-flex flex-wrap gap-3 small">
                <Link href="/pricing" className="text-decoration-none">
                  Pricing
                </Link>
                <Link href="/integrations" className="text-decoration-none">
                  Integrations
                </Link>
                <Link href="/support" className="text-decoration-none">
                  Support
                </Link>
                <Link href="/terms" className="text-decoration-none">
                  Terms
                </Link>
                <a href="/api/v1/openapi.json" className="text-decoration-none">
                  API Spec
                </a>
                <Link href="/privacy" className="text-decoration-none">
                  Privacy
                </Link>
                <Link href="/accessibility" className="text-decoration-none">
                  Accessibility
                </Link>
              </div>
            </div>
          </footer>
        </div>
      </div>

      {guideOpen && (
        <div
          className="modal d-block"
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-labelledby="quickGuideModalLabel"
          style={{ backgroundColor: "rgba(15, 23, 42, 0.55)" }}
        >
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content shadow">
              <div className="modal-header">
                <h2 className="modal-title h5 mb-0" id="quickGuideModalLabel">
                  How to use SportsTrade in 3 steps
                </h2>
                <button
                  type="button"
                  className="btn-close"
                  aria-label="Close quick guide"
                  onClick={() => setGuideOpen(false)}
                />
              </div>
              <div className="modal-body">
                <ol className="mb-0 ps-3">
                  <li className="mb-2">
                    Press <strong>Cmd+K</strong> (or Ctrl+K) anytime to jump to any shop, order, scenario, or screen.
                  </li>
                  <li className="mb-2">
                    Create a shop in <strong>Shops &amp; Storefronts</strong>, place an order on its live storefront, and ship it in <strong>Orders &amp; Invoicing</strong>.
                  </li>
                  <li>
                    Use <strong>Undo</strong> (or Ctrl+Z) after edits, and test shocks in <strong>Scenario Builder</strong> and <strong>Usability Lab</strong>.
                  </li>
                </ol>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-primary" onClick={() => setGuideOpen(false)}>
                  Got it
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showReceipt && (
        <div
          className="offcanvas offcanvas-end"
          tabIndex={-1}
          id="apiReceiptDrawer"
          aria-labelledby="apiReceiptDrawerLabel"
          style={{ width: "min(520px, 100vw)" }}
        >
          <div className="offcanvas-header border-bottom">
            <h2 className="offcanvas-title h5 mb-0" id="apiReceiptDrawerLabel">
              Technical API Log
            </h2>
            <button
              type="button"
              className="btn-close"
              data-bs-dismiss="offcanvas"
              aria-label="Close API log"
            />
          </div>
          <div className="offcanvas-body">
            <p className="small text-body-secondary mb-2">{statusMsg}</p>
            <pre className="st-receipt" aria-live="polite" tabIndex={0}>
              {receipt}
            </pre>
          </div>
        </div>
      )}

      <div className="toast-container position-fixed bottom-0 end-0 p-3" style={{ zIndex: 1090 }}>
        <div
          className={`toast ${toastOpen ? "show" : ""}`}
          role="status"
          aria-live="polite"
          aria-atomic="true"
        >
          <div className="toast-header">
            <strong className="me-auto">SportsTrade Update</strong>
            <button
              type="button"
              className="btn-close"
              aria-label="Dismiss notification"
              onClick={() => setToastOpen(false)}
            />
          </div>
          <div className="toast-body d-flex flex-wrap align-items-center justify-content-between gap-2">
            <span>{statusMsg}</span>
            {snap?.undoAvailable && (
              <button
                type="button"
                className="btn btn-outline-secondary btn-sm-table"
                onClick={() => void undoLastAction()}
              >
                Undo
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
