import type { Metadata } from "next";
import { Space_Grotesk, IBM_Plex_Sans, IBM_Plex_Mono } from "next/font/google";
import { TradeProvider } from "@/components/TradeProvider";
import "./globals.css";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-display",
  display: "swap",
});

const ibmPlexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-mono",
  display: "swap",
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://sportstrade-os.vercel.app";

export const metadata: Metadata = {
  title: "SportsTrade OS | Malta-EU Import, B2B, B2C & WMS Platform",
  description:
    "Synthetic Malta-EU sports trade OS: event-sourced ledger, landed cost engine, B2B credit & margin guardrails, Hal Far WMS, and B2C fraud shield.",
  alternates: { canonical: siteUrl },
  openGraph: {
    type: "website",
    title: "SportsTrade OS | Malta-EU Sports Trade Reference Platform",
    description:
      "End-to-end import/export, B2B wholesale credit risk, seasonal replenishment, WMS wave picking, and immutable SHA-256 audit ledger.",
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
    "Synthetic Malta-EU sports importer reference platform with decimal money invariants, event-sourced inventory, and 4-role RBAC.",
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
      name: "Does SportsTrade OS use real company or customer data?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "No. All entities including Valletta Athletic Imports Ltd [SYNTHETIC], EORI codes, containers, and case study KPIs are strictly synthetic.",
      },
    },
    {
      "@type": "Question",
      name: "How are monetary rounding errors prevented in landed cost calculations?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "All amounts use fixed-point BigInt decimal math scaled at 4 decimal places (DECIMAL(19,4)) with largest-remainder allocation.",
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
    <html
      lang="en"
      className={`${spaceGrotesk.variable} ${ibmPlexSans.variable} ${ibmPlexMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <meta name="referrer" content="strict-origin-when-cross-origin" />
        <style
          dangerouslySetInnerHTML={{
            __html: `
              @font-face { font-family: "Space Grotesk"; src: local("Space Grotesk"), local("Helvetica Neue"); font-display: swap; }
              @font-face { font-family: "IBM Plex Sans"; src: local("IBM Plex Sans"), local("Helvetica Neue"); font-display: swap; }
              :focus-visible { outline: 2px solid var(--accent, #0b6e6a); outline-offset: 2px; }
              @media (prefers-reduced-motion: reduce) {
                html { scroll-behavior: auto; }
                *, *::before, *::after { transition-duration: 0.01ms !important; animation-duration: 0.01ms !important; }
              }
            `,
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(orgJsonLd) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(appJsonLd) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
        />
      </head>
      <body>
        <TradeProvider>{children}</TradeProvider>
      </body>
    </html>
  );
}
