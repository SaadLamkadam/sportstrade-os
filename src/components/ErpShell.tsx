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
} from "lucide-react";
import { useTrade, type Role } from "./TradeProvider";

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
  const { role, setRole, theme, cycleTheme, statusMsg, receipt } = useTrade();
  const [toastOpen, setToastOpen] = useState(false);

  // Sync Bootstrap 5.3 color mode attribute with TradeProvider theme
  useEffect(() => {
    const html = document.documentElement;
    html.setAttribute("data-bs-theme", theme === "dark" ? "dark" : "light");
  }, [theme]);

  // Show a brief Bootstrap toast whenever an action updates statusMsg
  useEffect(() => {
    if (!statusMsg || statusMsg.includes("Ready")) return;
    setToastOpen(true);
    const timer = setTimeout(() => setToastOpen(false), 4500);
    return () => clearTimeout(timer);
  }, [statusMsg]);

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

  const renderNav = () => (
    <nav aria-label="Workspace pages">
      {navGroups.map((group) => (
        <div key={group.label} className="mb-3">
          <div className="st-nav-heading">{group.label}</div>
          <ul className="nav flex-column gap-1 px-2">
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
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
      <a href="#main" className="skip-link">
        Skip to main content
      </a>

      <div className="st-shell">
        {/* Desktop docked sidebar */}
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
          <div className="mt-auto px-3 pt-3 border-top small text-body-secondary">
            <div className="fw-semibold text-body">Malta EU Trade Hub</div>
            <div className="st-mono">SYNTHETIC DEMO</div>
          </div>
        </aside>

        {/* Mobile Bootstrap Offcanvas sidebar */}
        <div
          className="offcanvas offcanvas-start"
          tabIndex={-1}
          id="mobileNavDrawer"
          aria-labelledby="mobileNavDrawerLabel"
        >
          <div className="offcanvas-header border-bottom">
            <h2 className="offcanvas-title h5 mb-0" id="mobileNavDrawerLabel">
              SportsTrade Menu
            </h2>
            <button
              type="button"
              className="btn-close"
              data-bs-dismiss="offcanvas"
              aria-label="Close navigation menu"
            />
          </div>
          <div className="offcanvas-body px-0">{renderNav()}</div>
        </div>

        {/* Main column */}
        <div className="st-main-col">
          <header className="st-topbar navbar navbar-expand-lg px-3 px-lg-4 py-2">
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
              {/* Bootstrap Popper Dropdown: Role Switcher */}
              <div className="dropdown">
                <button
                  type="button"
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
                data-bs-toggle="modal"
                data-bs-target="#quickGuideModal"
              >
                <HelpCircle size={16} aria-hidden="true" />
                <span className="d-none d-md-inline">Quick Guide</span>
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
                  <span className="d-none d-md-inline">API Log</span>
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

              <Link href="/login" className="btn btn-outline-secondary">
                Sign In
              </Link>
            </div>
          </header>

          <main id="main" className="container-fluid px-3 px-lg-4 py-4 flex-grow-1">
            {children}
          </main>

          <footer className="border-top bg-body-tertiary px-3 px-lg-4 py-3 mt-auto">
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3">
              <div>
                <h2 className="h6 mb-1">SportsTrade Malta (Sample Data)</h2>
                <div className="small text-body-secondary">
                  Valletta Athletic Imports Ltd · All names and numbers are synthetic.
                </div>
              </div>
              <div className="d-flex flex-wrap gap-3 small">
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

      {/* Bootstrap Modal: Plain-English Quick Guide */}
      <div
        className="modal fade"
        id="quickGuideModal"
        tabIndex={-1}
        aria-labelledby="quickGuideModalLabel"
        aria-hidden="true"
      >
        <div className="modal-dialog modal-dialog-centered">
          <div className="modal-content">
            <div className="modal-header">
              <h2 className="modal-title h5 mb-0" id="quickGuideModalLabel">
                How to use SportsTrade in 3 steps
              </h2>
              <button
                type="button"
                className="btn-close"
                data-bs-dismiss="modal"
                aria-label="Close quick guide"
              />
            </div>
            <div className="modal-body">
              <ol className="mb-0 ps-3">
                <li className="mb-2">
                  Pick your view in the top bar (Manager, Import Buyer, Retail Shop, or Warehouse Staff).
                </li>
                <li className="mb-2">
                  Use the left menu to check incoming ships, approve shop discounts, or reserve shoe sizes.
                </li>
                <li>
                  Open the <strong>API Log</strong> drawer anytime to inspect the exact live JSON receipt from each button click.
                </li>
              </ol>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-primary" data-bs-dismiss="modal">
                Got it
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Bootstrap Offcanvas: Technical API Receipt Drawer */}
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

      {/* Live Bootstrap Toast notification */}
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
          <div className="toast-body">{statusMsg}</div>
        </div>
      </div>
    </>
  );
}
