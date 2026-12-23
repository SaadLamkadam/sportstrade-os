"use client";

import { ErpShell } from "@/components/ErpShell";

export default function AccessibilityPage() {
  return (
    <ErpShell breadcrumb="Governance / Accessibility Statement" showReceipt={false}>
      <div className="bs-panel panel-success">
        <div className="bs-panel-heading">
          <span>Accessibility Statement (WCAG 2.2 AA &amp; EAA)</span>
          <span className="bs-label label-success">COMPLIANT</span>
        </div>
        <div className="bs-panel-body">
          <p>SportsTrade OS is engineered to meet WCAG 2.2 Level AA and European Accessibility Act (EAA) standards: keyboard skip links, visible focus rings, 44x44px minimum touch targets, semantic table captions and headers, 4.5:1+ contrast across both light and dark themes, and full <code>prefers-reduced-motion</code> support.</p>
        </div>
      </div>
    </ErpShell>
  );
}
