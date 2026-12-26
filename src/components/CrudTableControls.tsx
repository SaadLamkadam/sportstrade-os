"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Download, Search, X } from "lucide-react";

export interface FilterConfig {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
}

interface DataGridToolbarProps {
  searchId: string;
  searchLabel: string;
  searchValue: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder?: string;
  filters?: FilterConfig[];
  totalShowing: number;
  totalAll: number;
  onExportCsv?: () => void;
}

export function DataGridToolbar({
  searchId,
  searchLabel,
  searchValue,
  onSearchChange,
  searchPlaceholder = "Search rows...",
  filters = [],
  totalShowing,
  totalAll,
  onExportCsv,
}: DataGridToolbarProps) {
  return (
    <div className="row g-2 align-items-end mb-3">
      <div className="col-12 col-md-4">
        <label htmlFor={searchId} className="form-label small fw-semibold mb-1">
          {searchLabel}
        </label>
        <div className="input-group">
          <span className="input-group-text bg-body-tertiary" aria-hidden="true">
            <Search size={16} />
          </span>
          <input
            id={searchId}
            type="search"
            className="form-control"
            placeholder={searchPlaceholder}
            value={searchValue}
            onChange={(e) => onSearchChange(e.target.value)}
          />
          {searchValue && (
            <button
              type="button"
              className="btn btn-outline-secondary"
              aria-label="Clear search"
              onClick={() => onSearchChange("")}
            >
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {filters.map((f) => (
        <div key={f.id} className="col-6 col-md-2">
          <label htmlFor={f.id} className="form-label small fw-semibold mb-1">
            {f.label}
          </label>
          <select
            id={f.id}
            className="form-select"
            value={f.value}
            onChange={(e) => f.onChange(e.target.value)}
          >
            {f.options.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      ))}

      <div className="col-12 col-md ms-md-auto d-flex flex-wrap align-items-center justify-content-md-end gap-2">
        <span className="small text-body-secondary num">
          Showing {totalShowing} of {totalAll}
        </span>
        {onExportCsv && (
          <button type="button" className="btn btn-outline-secondary" onClick={onExportCsv}>
            <Download size={16} aria-hidden="true" />
            <span>Export CSV</span>
          </button>
        )}
      </div>
    </div>
  );
}

interface DataGridPaginationProps {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (next: number) => void;
  onPageSizeChange: (next: number) => void;
  idPrefix: string;
}

export function DataGridPagination({
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
  idPrefix,
}: DataGridPaginationProps) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);
  const start = total === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const end = Math.min(total, safePage * pageSize);

  return (
    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 pt-3 border-top mt-2">
      <div className="d-flex align-items-center gap-2">
        <label htmlFor={`${idPrefix}-size`} className="small text-body-secondary mb-0">
          Rows per page
        </label>
        <select
          id={`${idPrefix}-size`}
          className="form-select"
          style={{ width: "86px" }}
          value={pageSize}
          onChange={(e) => {
            onPageSizeChange(Number(e.target.value));
            onPageChange(1);
          }}
        >
          <option value={5}>5</option>
          <option value={10}>10</option>
          <option value={25}>25</option>
        </select>
        <span className="small text-body-secondary num">
          {start}-{end} of {total}
        </span>
      </div>

      <div className="d-flex gap-2">
        <button
          type="button"
          className="btn btn-outline-secondary"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
        >
          Previous
        </button>
        <button
          type="button"
          className="btn btn-outline-secondary"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(safePage + 1)}
        >
          Next
        </button>
      </div>
    </div>
  );
}

interface CrudModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}

export function CrudModal({ open, title, onClose, children, footer }: CrudModalProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    openerRef.current = document.activeElement as HTMLElement | null;

    const getFocusable = () => {
      const root = dialogRef.current;
      if (!root) return [] as HTMLElement[];
      return Array.from(
        root.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      );
    };

    const timer = setTimeout(() => {
      const list = getFocusable();
      if (list.length > 0) list[0].focus();
    }, 0);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === "Tab") {
        const list = getFocusable();
        if (list.length === 0) return;
        const first = list[0];
        const last = list[list.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", onKey);
      if (openerRef.current && typeof openerRef.current.focus === "function") {
        openerRef.current.focus();
      }
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="modal d-block"
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      style={{ backgroundColor: "rgba(15, 23, 42, 0.55)" }}
    >
      <div className="modal-dialog modal-dialog-centered modal-lg">
        <div className="modal-content shadow" ref={dialogRef}>
          <div className="modal-header">
            <h2 className="modal-title h5 mb-0">{title}</h2>
            <button type="button" className="btn-close" aria-label="Close modal" onClick={onClose} />
          </div>
          <div className="modal-body">{children}</div>
          {footer && <div className="modal-footer">{footer}</div>}
        </div>
      </div>
    </div>
  );
}

export function exportRowsToCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const esc = (v: string | number) => `"${String(v ?? "").replaceAll('"', '""')}"`;
  const csv = [headers.map(esc).join(","), ...rows.map((r) => r.map(esc).join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
