"use client";

import type { ReactNode } from "react";

export interface FieldValidationError {
  fieldId: string;
  label: string;
  what: string;
  why: string;
  fix: string;
}

interface GovErrorSummaryProps {
  title?: string;
  errors: FieldValidationError[];
}

export function GovErrorSummary({
  title = "There is a problem",
  errors,
}: GovErrorSummaryProps) {
  if (errors.length === 0) return null;
  return (
    <div
      className="st-error-summary mb-3"
      role="alert"
      aria-labelledby="gov-error-summary-title"
      tabIndex={-1}
    >
      <h3 id="gov-error-summary-title" className="h6 fw-bold mb-2">
        {title}
      </h3>
      <ul className="mb-0 ps-3 small">
        {errors.map((err) => (
          <li key={`${err.fieldId}-${err.what}`} className="mb-1">
            <a href={`#${err.fieldId}`} className="fw-semibold text-decoration-underline">
              {err.label}: {err.what}
            </a>
            {" "}
            <span>{err.why} {err.fix}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface ValidatedFieldProps {
  id: string;
  label: string;
  hint?: string;
  error?: FieldValidationError | null;
  children: ReactNode;
}

export function ValidatedField({ id, label, hint, error, children }: ValidatedFieldProps) {
  return (
    <div>
      <label htmlFor={id} className="form-label small fw-semibold mb-1">
        {label}
      </label>
      {hint && (
        <div id={`${id}-hint`} className="form-text small mt-0 mb-1">
          {hint}
        </div>
      )}
      {children}
      {error && (
        <div id={`${id}-error`} className="invalid-feedback d-block small mt-1" role="alert">
          <strong>What:</strong> {error.what}{" "}
          <strong>Why:</strong> {error.why}{" "}
          <strong>Fix:</strong> {error.fix}
        </div>
      )}
    </div>
  );
}

interface PageHeaderCardProps {
  title: string;
  description: string;
  demoLabel?: string;
  primaryAction?: ReactNode;
  secondaryActions?: ReactNode;
}

export function PageHeaderCard({
  title,
  description,
  demoLabel = "Demo sandbox",
  primaryAction,
  secondaryActions,
}: PageHeaderCardProps) {
  return (
    <section className="card shadow-sm mb-3 st-band-compact" aria-label={`${title} header`}>
      <div className="row g-3 align-items-center">
        <div className="col-lg-7">
          <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
            <h1 className="mb-0">{title}</h1>
            <span className="st-status st-tone-neutral">{demoLabel}</span>
          </div>
          <p className="text-body-secondary mb-0">{description}</p>
        </div>
        <div className="col-lg-5 d-flex flex-wrap gap-2 justify-content-lg-end st-header-actions">
          {primaryAction}
          {secondaryActions}
        </div>
      </div>
    </section>
  );
}
