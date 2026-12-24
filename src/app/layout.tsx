import type { Metadata } from "next";
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-sans/700.css";
import "bootstrap/dist/css/bootstrap.min.css";
import "./theme-enterprise.css";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { TradeProvider } from "@/components/TradeProvider";
import { BootstrapClient } from "@/components/BootstrapClient";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://sportstrade-os.vercel.app";

export const metadata: Metadata = {
  title: "SportsTrade OS | Malta Sports Trade & Warehouse Hub",
  description:
    "Easy-to-use sports import, wholesale, and warehouse dashboard for Malta and EU teams. Track ships, stock sizes, store credit, and returns.",
  alternates: { canonical: siteUrl },
  openGraph: {
    type: "website",
    title: "SportsTrade OS | Malta Sports Trade & Warehouse Hub",
    description:
      "Track ships arriving in Malta, check stock by shoe size, approve wholesale discounts, and keep warehouse picks fast.",
    url: siteUrl,
  },
};

const orgJsonLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "Saad Lamkadam Engineering",
  url: "https://saadlamkadam.vercel.app",
};

const appJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "SportsTrade OS",
  description:
    "Simple Malta sports import, wholesale, and warehouse hub built on synthetic demo data.",
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web",
  url: siteUrl,
};

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: [
    {
      "@type": "Question",
      name: "Is this real customer data?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "No. All shops, ships, shoes, and numbers are safe sample data made for this demo.",
      },
    },
    {
      "@type": "Question",
      name: "Can a new intern use this without training?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Yes. Every screen uses plain English, clear checklists, and helpful alerts before any mistake happens.",
      },
    },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-bs-theme="light" suppressHydrationWarning>
      <head>
        <meta name="referrer" content="strict-origin-when-cross-origin" />
        <style
          dangerouslySetInnerHTML={{
            __html: `
              @font-face { font-family: "IBM Plex Sans"; src: local("IBM Plex Sans"); font-display: swap; }
              h1 { font-size: clamp(1.85rem, 2.4vw, 2.125rem); }
              :focus-visible { outline: 2px solid #1d4ed8; outline-offset: 2px; }
              @media (prefers-color-scheme: dark) {
                :root { --color-bg: #0b1320; --color-surface: #132033; --color-text: #e6edf3; }
              }
              @media (prefers-reduced-motion: reduce) {
                html { scroll-behavior: auto; }
                *, *::before, *::after { transition-duration: 0.01ms !important; animation-duration: 0.01ms !important; }
              }
            `,
          }}
        />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(orgJsonLd) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(appJsonLd) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />
      </head>
      <body>
        <NuqsAdapter>
          <TradeProvider>
            <BootstrapClient />
            {children}
          </TradeProvider>
        </NuqsAdapter>
      </body>
    </html>
  );
}
