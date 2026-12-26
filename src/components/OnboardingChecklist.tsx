"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Circle } from "lucide-react";

const STORAGE_KEY = "sportstrade.onboarding.v1";

const STEPS = [
  { id: "catalog", label: "Review or import catalogue", href: "/inventory" },
  { id: "shops", label: "Set storefront price lists", href: "/shops" },
  { id: "imports", label: "Inspect incoming container & supplier", href: "/imports" },
  { id: "integrations", label: "Verify shipping & integrations", href: "/integrations" },
  { id: "roles", label: "Test role personas", href: "/account" },
];

export function OnboardingChecklist() {
  const [done, setDone] = useState<string[]>([]);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as string[];
        if (Array.isArray(parsed)) setDone(parsed);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggle = (id: string) => {
    setDone((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const allComplete = done.length === STEPS.length;

  if (allComplete && collapsed) {
    return (
      <div className="mb-3">
        <button
          type="button"
          className="btn btn-outline-secondary btn-sm"
          onClick={() => setCollapsed(false)}
        >
          Show setup checklist ({done.length}/{STEPS.length})
        </button>
      </div>
    );
  }

  return (
    <section className="card shadow-sm mb-3 st-band-compact" aria-label="First-run setup checklist">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
        <div>
          <h2 className="h6 mb-0">First-Run Setup Checklist</h2>
          <span className="small text-body-secondary">
            {done.length} of {STEPS.length} steps complete (saved locally)
          </span>
        </div>
        {allComplete && (
          <button
            type="button"
            className="btn btn-outline-secondary btn-sm"
            onClick={() => setCollapsed(true)}
          >
            Hide checklist
          </button>
        )}
      </div>
      <ul className="list-unstyled mb-0 row g-2">
        {STEPS.map((step) => {
          const isDone = done.includes(step.id);
          return (
            <li key={step.id} className="col-md-6 col-xl-4">
              <div className="d-flex align-items-center gap-2 border rounded px-2 py-2 bg-body">
                <button
                  type="button"
                  className="btn btn-link p-0 text-decoration-none"
                  aria-label={isDone ? `Mark "${step.label}" incomplete` : `Mark "${step.label}" complete`}
                  onClick={() => toggle(step.id)}
                >
                  {isDone ? (
                    <CheckCircle2 size={18} className="text-success" aria-hidden="true" />
                  ) : (
                    <Circle size={18} className="text-secondary" aria-hidden="true" />
                  )}
                </button>
                <Link
                  href={step.href}
                  className={`small text-decoration-none ${isDone ? "text-body-secondary text-decoration-line-through" : "fw-medium"}`}
                >
                  {step.label}
                </Link>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
