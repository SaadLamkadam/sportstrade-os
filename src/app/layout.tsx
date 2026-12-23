import type { Metadata } from "next";
import { Public_Sans, IBM_Plex_Mono } from "next/font/google";
import { TradeProvider } from "@/components/TradeProvider";
import "./globals.css";

const publicSans = Public_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-mono",
  display: "swap",
});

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
    <html lang="en" className={`${publicSans.variable} ${ibmPlexMono.variable}`} suppressHydrationWarning>
      <head>
        <meta name="referrer" content="strict-origin-when-cross-origin" />
        <style
          dangerouslySetInnerHTML={{
            __html: `
              @font-face { font-family: "Public Sans"; src: local("Public Sans"), local("Helvetica Neue"); font-display: swap; }
              :focus-visible { outline: 2px solid var(--vx-primary, #1d4ed8); outline-offset: 2px; }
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
        <TradeProvider>{children}</TradeProvider>
      </body>
    </html>
  );
}
