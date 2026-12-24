"use client";

import Link from "next/link";
import { CheckCircle2, Layers, ShieldCheck, Store } from "lucide-react";
import { ErpShell } from "@/components/ErpShell";

const PLANS = [
  {
    name: "Sandbox Evaluator",
    price: "EUR 0",
    cadence: "free forever",
    badge: "Current Live Mode",
    tone: "st-tone-teal",
    summary: "Explore synthetic Malta-EU trade workflows with zero credit card required.",
    ctaLabel: "Create Sandbox Account",
    ctaHref: "/signup",
    features: [
      "Synthetic 14-SKU catalog across 3 locations",
      "4-bucket inventory ledger & idempotency checks",
      "Landed cost calculator (FOB to Hal Far)",
      "HMAC-signed demo role sessions",
      "In-process EDI 850/856, PDF, Barcode & CSV previews",
    ],
  },
  {
    name: "SMB Trade Desk",
    price: "EUR 149",
    cadence: "per month (reference)",
    badge: "Reference Tier",
    tone: "st-tone-cobalt",
    summary: "Designed for growing EU sports importers managing wholesale credit and customs.",
    ctaLabel: "View Integration Requirements",
    ctaHref: "/integrations",
    features: [
      "Bring-your-own PostgreSQL / Supabase persistence",
      "Role-locked buyer, warehouse, and retailer accounts",
      "Malta / EU VAT & reverse-charge order invoicing",
      "B2B credit exposure holds & margin floor guardrails",
      "Audit hash chain export (CSV / JSON)",
    ],
  },
  {
    name: "Multi-Shop & WMS",
    price: "EUR 399",
    cadence: "per month (reference)",
    badge: "Reference Tier",
    tone: "st-tone-amber",
    summary: "Full multi-storefront operations, wave picking, and partner EDI workflows.",
    ctaLabel: "Contact Support / Sales",
    ctaHref: "/support",
    features: [
      "Unlimited B2C, club micro-shop, and outlet storefronts",
      "Serpentine wave picking & ABC shelf slotting",
      "Order-linked RMA grading & outlet refurb routing",
      "ANSI X12 850/856/810 & HMAC webhook rails",
      "Priority P0/P1 incident SLA (reference target)",
    ],
  },
];

export default function PricingPage() {
  return (
    <ErpShell breadcrumb="Pricing & Plans" showReceipt={false}>
      <section className="card shadow-sm mb-3 st-band-compact" aria-label="Pricing header">
        <div className="row g-3 align-items-center">
          <div className="col-lg-8">
            <h1 className="mb-1">Pricing &amp; Reference Plans</h1>
            <p className="text-body-secondary mb-0">
              Transparent plan architecture for Malta-EU sports importers and multi-channel retailers.
            </p>
          </div>
          <div className="col-lg-4 d-flex flex-wrap gap-2 justify-content-lg-end">
            <Link href="/signup" className="btn btn-primary">
              Create Free Account
            </Link>
            <Link href="/support" className="btn btn-outline-secondary">
              Ask a Question
            </Link>
          </div>
        </div>
      </section>

      <div className="alert alert-warning mb-3" role="note">
        <strong>Synthetic Reference Pricing:</strong> SportsTrade OS is currently a demo sandbox. Live billing,
        Stripe checkout, and paid subscriptions are not enabled on this deployment.
      </div>

      <section className="row g-3 mb-3" aria-label="Plan cards">
        {PLANS.map((plan, idx) => (
          <div key={plan.name} className="col-lg-4">
            <div className="card shadow-sm st-band-workspace h-100 d-flex flex-column">
              <div className="d-flex justify-content-between align-items-start mb-2">
                <span className={`st-status ${plan.tone}`}>{plan.badge}</span>
                {idx === 0 ? <ShieldCheck size={20} aria-hidden="true" /> : idx === 1 ? <Store size={20} aria-hidden="true" /> : <Layers size={20} aria-hidden="true" />}
              </div>
              <h2 className="h4 mb-1">{plan.name}</h2>
              <div className="fs-2 fw-bold num mb-0">{plan.price}</div>
              <div className="small text-body-secondary mb-3">{plan.cadence}</div>
              <p className="small text-body-secondary">{plan.summary}</p>
              <ul className="list-unstyled small mb-4 flex-grow-1">
                {plan.features.map((f) => (
                  <li key={f} className="d-flex align-items-start gap-2 mb-2">
                    <CheckCircle2 size={16} className="text-success flex-shrink-0 mt-1" aria-hidden="true" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <Link href={plan.ctaHref} className={`btn ${idx === 0 ? "btn-primary" : "btn-outline-secondary"} w-100`}>
                {plan.ctaLabel}
              </Link>
            </div>
          </div>
        ))}
      </section>
    </ErpShell>
  );
}
