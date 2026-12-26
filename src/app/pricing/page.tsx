"use client";

import Link from "next/link";
import { CheckCircle2, Layers, ShieldCheck, Store } from "lucide-react";
import { ErpShell } from "@/components/ErpShell";
import { PLAN_ENTITLEMENTS } from "@/lib/billing/entitlements";

const PLAN_META = [
  {
    entitlement: PLAN_ENTITLEMENTS.SANDBOX,
    badge: "Current Live Mode",
    tone: "st-tone-teal",
    summary: "Explore synthetic Malta-EU trade workflows with zero credit card required.",
    ctaLabel: "Create Sandbox Account",
    ctaHref: "/signup",
  },
  {
    entitlement: PLAN_ENTITLEMENTS.SMB_TRADE_DESK,
    badge: "Reference Tier",
    tone: "st-tone-cobalt",
    summary: "Designed for growing EU sports importers managing wholesale credit and customs.",
    ctaLabel: "View Integration Requirements",
    ctaHref: "/integrations",
  },
  {
    entitlement: PLAN_ENTITLEMENTS.MULTI_SHOP_WMS,
    badge: "Reference Tier",
    tone: "st-tone-amber",
    summary: "Full multi-storefront operations, wave picking, and partner EDI workflows.",
    ctaLabel: "Contact Support / Sales",
    ctaHref: "/support",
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
              Plan limits and features below are read directly from the server entitlement map so pricing and enforcement stay in sync.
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
        {PLAN_META.map(({ entitlement: ent, badge, tone, summary, ctaLabel, ctaHref }, idx) => (
          <div key={ent.tier} className="col-lg-4">
            <div className="card shadow-sm st-band-workspace h-100 d-flex flex-column">
              <div className="d-flex justify-content-between align-items-start mb-2">
                <span className={`st-status ${tone}`}>{badge}</span>
                {idx === 0 ? (
                  <ShieldCheck size={20} aria-hidden="true" />
                ) : idx === 1 ? (
                  <Store size={20} aria-hidden="true" />
                ) : (
                  <Layers size={20} aria-hidden="true" />
                )}
              </div>
              <h2 className="h4 mb-1">{ent.name}</h2>
              <div className="fs-2 fw-bold num mb-0">EUR {ent.monthlyPriceEur}</div>
              <div className="small text-body-secondary mb-3">
                {ent.monthlyPriceEur === 0 ? "free forever" : "per month (reference)"}
              </div>
              <p className="small text-body-secondary">{summary}</p>
              <p className="small fw-semibold mb-2">
                Up to {ent.maxShops} shop(s), {ent.maxUsers} users, {ent.apiRateLimitPerMin} req/min
              </p>
              <ul className="list-unstyled small mb-4 flex-grow-1">
                {ent.features.map((f) => (
                  <li key={f} className="d-flex align-items-start gap-2 mb-2">
                    <CheckCircle2 size={16} className="text-success flex-shrink-0 mt-1" aria-hidden="true" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <Link
                href={ctaHref}
                className={`btn ${idx === 0 ? "btn-primary" : "btn-outline-secondary"} w-100`}
              >
                {ctaLabel}
              </Link>
            </div>
          </div>
        ))}
      </section>
    </ErpShell>
  );
}
