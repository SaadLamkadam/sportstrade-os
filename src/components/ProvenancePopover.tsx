"use client";

import { useEffect, useRef, useState } from "react";
import { Info } from "lucide-react";

export interface ProvenanceRow {
  label: string;
  value: string;
}

interface ProvenancePopoverProps {
  label: string;
  formula: string;
  rows: ProvenanceRow[];
  buttonText?: string;
}

export function ProvenancePopover({ label, formula, rows, buttonText }: ProvenancePopoverProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  return (
    <span ref={wrapRef} className="position-relative d-inline-flex align-items-center gap-1">
      <button
        type="button"
        className="btn btn-link p-0 text-decoration-none d-inline-flex align-items-center gap-1 small"
        style={{ minHeight: "32px", minWidth: "32px", color: "inherit" }}
        aria-expanded={open}
        aria-label={`Explain ${label}`}
        onClick={() => setOpen((v) => !v)}
      >
        {buttonText && <span className="num fw-semibold">{buttonText}</span>}
        <Info size={14} aria-hidden="true" />
      </button>
      {open && (
        <div
          role="dialog"
          aria-label={`${label} breakdown`}
          className="card shadow p-3 text-start"
          style={{
            position: "absolute",
            top: "100%",
            right: 0,
            zIndex: 1050,
            minWidth: "260px",
            maxWidth: "320px",
          }}
        >
          <div className="d-flex justify-content-between align-items-center mb-1">
            <strong className="small">{label}</strong>
            <button
              type="button"
              className="btn-close"
              aria-label={`Close ${label} breakdown`}
              style={{ minWidth: "28px", minHeight: "28px" }}
              onClick={() => setOpen(false)}
            />
          </div>
          <div className="small text-body-secondary mb-2">{formula}</div>
          <dl className="small mb-0">
            {rows.map((r) => (
              <div key={r.label} className="d-flex justify-content-between gap-2 border-top pt-1 mt-1">
                <dt className="fw-normal text-body-secondary">{r.label}</dt>
                <dd className="num fw-semibold mb-0">{r.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </span>
  );
}

interface ConsequencePreviewProps {
  title?: string;
  impacts: Array<{ label: string; before: string; after: string }>;
}

export function ConsequencePreview({ title = "Dry-run consequence preview", impacts }: ConsequencePreviewProps) {
  return (
    <div className="border rounded p-2 px-3 bg-body-tertiary small mb-3" role="region" aria-label={title}>
      <div className="fw-semibold mb-1">{title}</div>
      <div className="d-flex flex-wrap gap-3">
        {impacts.map((imp) => (
          <div key={imp.label} className="num">
            <span className="text-body-secondary">{imp.label}: </span>
            <span>{imp.before}</span>
            <span className="mx-1">-&gt;</span>
            <strong>{imp.after}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}
