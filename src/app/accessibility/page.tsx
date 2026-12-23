import Link from "next/link";

export default function AccessibilityPage() {
  return (
    <main id="main" className="shell" style={{ paddingTop: "3rem", paddingBottom: "4rem" }}>
      <Link href="/" className="btn">Back to SportsTrade OS</Link>
      <h1 style={{ marginTop: "1rem" }}>Accessibility Statement (WCAG 2.2 AA &amp; EAA)</h1>
      <p>
        SportsTrade OS is engineered to meet WCAG 2.2 Level AA and European Accessibility Act (EAA) standards: keyboard skip links, visible focus rings, 44x44px minimum touch targets, semantic table captions and headers, 4.5:1+ contrast across both light and dark themes, and full <code>prefers-reduced-motion</code> support.
      </p>
    </main>
  );
}
