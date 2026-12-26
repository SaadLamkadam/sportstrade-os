"use client";

import { ErpShell } from "@/components/ErpShell";

export default function AccessibilityPage() {
  return (
    <ErpShell breadcrumb="Accessibility Statement" showReceipt={false}>
      <section className="card shadow-sm mb-3 st-band-compact" aria-label="Accessibility header">
        <h1 className="mb-1">Accessibility Statement</h1>
        <p className="text-body-secondary mb-0">
          Honest scope of automated and manual accessibility verification for SportsTrade OS.
        </p>
      </section>

      <div className="row g-3">
        <div className="col-lg-8">
          <div className="card shadow-sm st-band-workspace h-100">
            <h2 className="mb-2">Current Verification Scope</h2>
            <p>
              Automated <code>axe-core</code> checks targeting WCAG 2.2 AA rules pass across tested routes in CI,
              with keyboard skip links, visible focus rings, 44x44px minimum touch targets, semantic table headers,
              and <code>prefers-reduced-motion</code> support.
            </p>
            <div className="alert alert-warning mb-3" role="status">
              <strong>Disclosure:</strong> A manual assistive-technology and human screen-reader audit
              (NVDA, VoiceOver, JAWS) has not yet been conducted. Automated checks alone do not certify full
              WCAG 2.2 AA or European Accessibility Act (EAA) conformance.
            </div>
            <h2 className="mb-2">Keyboard Shortcuts</h2>
            <div className="table-responsive border rounded" tabIndex={0}>
              <table className="table table-hover align-middle mb-0">
                <caption className="visually-hidden">Supported keyboard shortcuts</caption>
                <thead>
                  <tr>
                    <th scope="col">Shortcut</th>
                    <th scope="col">Action</th>
                  </tr>
                </thead>
                <tbody>
                  <tr><td className="num fw-semibold">Cmd+K / Ctrl+K</td><td>Open global cross-entity command palette</td></tr>
                  <tr><td className="num fw-semibold">Cmd+Z / Ctrl+Z</td><td>Undo last server-side state checkpoint</td></tr>
                  <tr><td className="num fw-semibold">?</td><td>Open or close keyboard shortcuts dialog</td></tr>
                  <tr><td className="num fw-semibold">g then o</td><td>Go to Orders &amp; Invoicing</td></tr>
                  <tr><td className="num fw-semibold">g then i</td><td>Go to Stock by Size (Inventory)</td></tr>
                  <tr><td className="num fw-semibold">g then w</td><td>Go to Picking &amp; Returns (WMS)</td></tr>
                  <tr><td className="num fw-semibold">/</td><td>Open global search</td></tr>
                  <tr><td className="num fw-semibold">n</td><td>Focus primary action button</td></tr>
                  <tr><td className="num fw-semibold">u</td><td>Undo last server-side checkpoint</td></tr>
                  <tr><td className="num fw-semibold">Escape</td><td>Close open modal or command palette</td></tr>
                  <tr><td className="num fw-semibold">Tab</td><td>Skip to main content link appears first</td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
        <div className="col-lg-4">
          <div className="card shadow-sm st-band-workspace h-100">
            <h2 className="mb-2">Report a Barrier</h2>
            <p className="small text-body-secondary mb-0">
              If you encounter a keyboard trap, contrast issue, or label error, open an issue on the
              GitHub repository with the route URL and assistive tool used.
            </p>
          </div>
        </div>
      </div>
    </ErpShell>
  );
}
