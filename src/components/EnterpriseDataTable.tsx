"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Download, Search, X } from "lucide-react";
import { exportRowsToCsv } from "./CrudTableControls";

export type TableDensity = "compact" | "standard" | "comfortable";

export interface DataTableColumn<T> {
  id: string;
  header: string;
  align?: "start" | "end";
  sortable?: boolean;
  sortValue?: (row: T) => string | number;
  exportValue?: (row: T) => string | number;
  cell: (row: T) => ReactNode;
  minWidth?: string;
}

export interface DataTableFilter<T> {
  id: string;
  label: string;
  options: Array<{ value: string; label: string }>;
  predicate: (row: T, selectedValue: string) => boolean;
}

export interface DataTableSavedView {
  id: string;
  label: string;
  search?: string;
  filters?: Record<string, string>;
  sortId?: string;
  sortDir?: "asc" | "desc";
}

export interface EnterpriseDataTableProps<T> {
  idPrefix: string;
  caption: string;
  rows: T[];
  getRowId: (row: T) => string;
  columns: DataTableColumn<T>[];
  searchLabel?: string;
  searchPlaceholder?: string;
  searchText?: (row: T) => string;
  filters?: DataTableFilter<T>[];
  savedViews?: DataTableSavedView[];
  syncUrl?: boolean;
  exportFilename?: string;
  initialSortId?: string;
  initialSortDir?: "asc" | "desc";
  initialPageSize?: number;
  selectable?: boolean;
  bulkActions?: (selectedRows: T[], clearSelection: () => void) => ReactNode;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  emptyTitle?: string;
  emptyBody?: string;
  stickyHeader?: boolean;
}

export function formatEur(value: string | number): string {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return String(value);
  return `EUR ${num.toLocaleString("en-GB", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function EnterpriseDataTable<T>({
  idPrefix,
  caption,
  rows,
  getRowId,
  columns,
  searchLabel = "Search records",
  searchPlaceholder = "Type to filter rows",
  searchText,
  filters = [],
  savedViews = [],
  syncUrl = true,
  exportFilename = "sportstrade-export.csv",
  initialSortId,
  initialSortDir = "asc",
  initialPageSize = 10,
  selectable = true,
  bulkActions,
  loading = false,
  error = null,
  onRetry,
  emptyTitle = "No matching records",
  emptyBody = "Try adjusting or clearing your search and filters.",
  stickyHeader = true,
}: EnterpriseDataTableProps<T>) {
  const [search, setSearch] = useState("");
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const [sortId, setSortId] = useState<string | null>(initialSortId ?? null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">(initialSortDir);
  const [density, setDensity] = useState<TableDensity>("standard");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialPageSize);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [activeViewId, setActiveViewId] = useState<string>("all");

  useEffect(() => {
    if (!syncUrl || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const q = params.get("q");
    if (q !== null) setSearch(q);
    const s = params.get("sort");
    if (s) setSortId(s);
    const d = params.get("dir");
    if (d === "asc" || d === "desc") setSortDir(d);
    const nextFilters: Record<string, string> = {};
    for (const f of filters) {
      const fv = params.get(`f_${f.id}`);
      if (fv) nextFilters[f.id] = fv;
    }
    if (Object.keys(nextFilters).length > 0) {
      setFilterValues(nextFilters);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!syncUrl || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (search.trim()) params.set("q", search.trim());
    else params.delete("q");
    if (sortId) params.set("sort", sortId);
    else params.delete("sort");
    if (sortId) params.set("dir", sortDir);
    else params.delete("dir");
    for (const f of filters) {
      const v = filterValues[f.id];
      if (v && v !== "ALL") params.set(`f_${f.id}`, v);
      else params.delete(`f_${f.id}`);
    }
    const qs = params.toString();
    const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`;
    window.history.replaceState(null, "", nextUrl);
  }, [syncUrl, search, sortId, sortDir, filterValues, filters]);

  const applySavedView = (view: DataTableSavedView | null) => {
    if (!view) {
      setActiveViewId("all");
      setSearch("");
      setFilterValues({});
      setSortId(initialSortId ?? null);
      setSortDir(initialSortDir);
      setPage(1);
      return;
    }
    setActiveViewId(view.id);
    setSearch(view.search ?? "");
    setFilterValues(view.filters ?? {});
    if (view.sortId) setSortId(view.sortId);
    if (view.sortDir) setSortDir(view.sortDir);
    setPage(1);
  };

  const hasActiveFilters =
    search.trim().length > 0 ||
    Object.values(filterValues).some((v) => v && v !== "ALL");

  const clearAllFilters = () => {
    setSearch("");
    setFilterValues({});
    setPage(1);
  };

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (q && searchText && !searchText(row).toLowerCase().includes(q)) {
        return false;
      }
      for (const f of filters) {
        const selected = filterValues[f.id] ?? "ALL";
        if (selected !== "ALL" && !f.predicate(row, selected)) {
          return false;
        }
      }
      return true;
    });
  }, [rows, search, searchText, filters, filterValues]);

  const sortedRows = useMemo(() => {
    if (!sortId) return filteredRows;
    const col = columns.find((c) => c.id === sortId);
    if (!col || !col.sortValue) return filteredRows;
    const dir = sortDir === "asc" ? 1 : -1;
    return [...filteredRows].sort((a, b) => {
      const av = col.sortValue!(a);
      const bv = col.sortValue!(b);
      if (typeof av === "number" && typeof bv === "number") {
        return (av - bv) * dir;
      }
      return String(av).localeCompare(String(bv)) * dir;
    });
  }, [filteredRows, columns, sortId, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const pagedRows = sortedRows.slice(startIdx, startIdx + pageSize);

  const visibleIds = pagedRows.map(getRowId);
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));
  const someVisibleSelected =
    visibleIds.some((id) => selectedIds.has(id)) && !allVisibleSelected;

  const selectedRows = useMemo(
    () => sortedRows.filter((r) => selectedIds.has(getRowId(r))),
    [sortedRows, selectedIds, getRowId],
  );

  const toggleSort = (colId: string) => {
    if (sortId === colId) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortId(colId);
      setSortDir("asc");
    }
    setPage(1);
  };

  const toggleAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        for (const id of visibleIds) next.delete(id);
      } else {
        for (const id of visibleIds) next.add(id);
      }
      return next;
    });
  };

  const toggleOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const exportCsvRows = (targetRows: T[], suffix = "") => {
    const exportCols = columns.filter((c) => c.exportValue);
    const cols = exportCols.length > 0 ? exportCols : columns.filter((c) => c.id !== "actions");
    const headers = cols.map((c) => c.header);
    const data = targetRows.map((row) =>
      cols.map((c) => {
        if (c.exportValue) return c.exportValue(row);
        if (c.sortValue) return c.sortValue(row);
        return "";
      }),
    );
    const name = suffix ? exportFilename.replace(/\.csv$/i, `${suffix}.csv`) : exportFilename;
    exportRowsToCsv(name, headers, data);
  };

  const densityClass =
    density === "compact"
      ? "st-density-compact"
      : density === "comfortable"
        ? "st-density-comfortable"
        : "st-density-standard";

  return (
    <div className="st-data-table" data-testid={`${idPrefix}-table`}>
      {/* Saved Views */}
      {savedViews.length > 0 && (
        <div className="d-flex flex-wrap align-items-center gap-2 mb-3" role="group" aria-label="Saved table views">
          <span className="small text-body-secondary fw-semibold">Views:</span>
          <button
            type="button"
            className={`btn btn-sm-table ${activeViewId === "all" ? "btn-primary" : "btn-outline-secondary"}`}
            aria-pressed={activeViewId === "all"}
            onClick={() => applySavedView(null)}
          >
            All records
          </button>
          {savedViews.map((v) => (
            <button
              key={v.id}
              type="button"
              className={`btn btn-sm-table ${activeViewId === v.id ? "btn-primary" : "btn-outline-secondary"}`}
              aria-pressed={activeViewId === v.id}
              onClick={() => applySavedView(v)}
            >
              {v.label}
            </button>
          ))}
        </div>
      )}

      {/* Toolbar */}
      <div className="row g-2 align-items-end mb-3">
        {searchText && (
          <div className="col-12 col-md-4">
            <label htmlFor={`${idPrefix}-search`} className="form-label small fw-semibold mb-1">
              {searchLabel}
            </label>
            <div className="input-group">
              <span className="input-group-text bg-body-tertiary" aria-hidden="true">
                <Search size={16} />
              </span>
              <input
                id={`${idPrefix}-search`}
                type="search"
                className="form-control"
                placeholder={searchPlaceholder}
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
              {search && (
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  aria-label="Clear search"
                  onClick={() => {
                    setSearch("");
                    setPage(1);
                  }}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        )}

        {filters.map((f) => (
          <div key={f.id} className="col-6 col-md-2">
            <label htmlFor={`${idPrefix}-${f.id}`} className="form-label small fw-semibold mb-1">
              {f.label}
            </label>
            <select
              id={`${idPrefix}-${f.id}`}
              className="form-select"
              value={filterValues[f.id] ?? "ALL"}
              onChange={(e) => {
                setFilterValues((prev) => ({ ...prev, [f.id]: e.target.value }));
                setPage(1);
              }}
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
          <div className="btn-group" role="group" aria-label="Table row density">
            {(["compact", "standard", "comfortable"] as TableDensity[]).map((mode) => (
              <button
                key={mode}
                type="button"
                className={`btn ${density === mode ? "btn-primary" : "btn-outline-secondary"}`}
                aria-pressed={density === mode}
                onClick={() => setDensity(mode)}
              >
                {mode === "compact" ? "Compact" : mode === "standard" ? "Standard" : "Comfortable"}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="btn btn-outline-secondary"
            disabled={sortedRows.length === 0}
            onClick={() => exportCsvRows(sortedRows)}
          >
            <Download size={16} aria-hidden="true" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Bulk action bar */}
      {selectable && selectedIds.size > 0 && (
        <div className="st-bulk-bar" role="region" aria-label="Bulk actions">
          <div className="fw-semibold small num">
            {selectedIds.size} {selectedIds.size === 1 ? "row" : "rows"} selected
          </div>
          <div className="d-flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-outline-secondary btn-sm-table"
              onClick={() => exportCsvRows(selectedRows, "-selected")}
            >
              Export selected CSV
            </button>
            {bulkActions?.(selectedRows, () => setSelectedIds(new Set()))}
            <button
              type="button"
              className="btn btn-outline-secondary btn-sm-table"
              onClick={() => setSelectedIds(new Set())}
            >
              Clear selection
            </button>
          </div>
        </div>
      )}

      {/* Error state */}
      {error && (
        <div className="alert alert-danger d-flex flex-wrap justify-content-between align-items-center gap-2" role="alert">
          <div>
            <strong>Could not load records:</strong> {error}
          </div>
          {onRetry && (
            <button type="button" className="btn btn-outline-secondary btn-sm-table" onClick={onRetry}>
              Retry
            </button>
          )}
        </div>
      )}

      {/* Table wrapper with sticky header */}
      <div
        className={`table-responsive border rounded ${stickyHeader ? "st-sticky-table-wrap" : ""}`}
        tabIndex={0}
        aria-busy={loading}
      >
        <table className={`table table-hover align-middle mb-0 ${densityClass}`}>
          <caption className="visually-hidden">{caption}</caption>
          <thead>
            <tr>
              {selectable && (
                <th scope="col" style={{ width: "48px" }}>
                  <input
                    type="checkbox"
                    className="form-check-input"
                    style={{ width: "20px", height: "20px" }}
                    aria-label="Select all visible rows"
                    checked={allVisibleSelected}
                    ref={(el) => {
                      if (el) el.indeterminate = someVisibleSelected;
                    }}
                    onChange={toggleAllVisible}
                  />
                </th>
              )}
              {columns.map((col) => {
                const isSorted = sortId === col.id;
                const ariaSort = col.sortable
                  ? isSorted
                    ? sortDir === "asc"
                      ? "ascending"
                      : "descending"
                    : "none"
                  : undefined;

                return (
                  <th
                    key={col.id}
                    scope="col"
                    aria-sort={ariaSort}
                    className={col.align === "end" ? "text-end" : undefined}
                    style={col.minWidth ? { minWidth: col.minWidth } : undefined}
                  >
                    {col.sortable && col.sortValue ? (
                      <button
                        type="button"
                        className={`st-sort-btn ${col.align === "end" ? "ms-auto" : ""}`}
                        onClick={() => toggleSort(col.id)}
                      >
                        <span>{col.header}</span>
                        {isSorted ? (
                          sortDir === "asc" ? (
                            <ArrowUp size={14} aria-hidden="true" />
                          ) : (
                            <ArrowDown size={14} aria-hidden="true" />
                          )
                        ) : (
                          <ArrowUpDown size={14} aria-hidden="true" className="opacity-50" />
                        )}
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: 4 }).map((_, idx) => (
                <tr key={`skel-${idx}`}>
                  <td colSpan={columns.length + (selectable ? 1 : 0)}>
                    <div className="st-skeleton-line" role="status" aria-label="Loading records" />
                  </td>
                </tr>
              ))
            ) : pagedRows.length === 0 ? (
              <tr>
                <td colSpan={columns.length + (selectable ? 1 : 0)} className="text-center py-4">
                  <div className="fw-semibold mb-1">{emptyTitle}</div>
                  <div className="small text-body-secondary mb-2">{emptyBody}</div>
                  {hasActiveFilters && (
                    <button type="button" className="btn btn-outline-secondary" onClick={clearAllFilters}>
                      Clear filters
                    </button>
                  )}
                </td>
              </tr>
            ) : (
              pagedRows.map((row) => {
                const rowId = getRowId(row);
                const isSelected = selectedIds.has(rowId);
                return (
                  <tr key={rowId} className={isSelected ? "table-active" : undefined}>
                    {selectable && (
                      <td>
                        <input
                          type="checkbox"
                          className="form-check-input"
                          style={{ width: "20px", height: "20px" }}
                          aria-label={`Select row ${rowId}`}
                          checked={isSelected}
                          onChange={() => toggleOne(rowId)}
                        />
                      </td>
                    )}
                    {columns.map((col) => (
                      <td
                        key={col.id}
                        className={col.align === "end" ? "text-end num" : undefined}
                      >
                        {col.cell(row)}
                      </td>
                    ))}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 pt-3 border-top mt-2">
        <div className="d-flex flex-wrap align-items-center gap-2">
          <label htmlFor={`${idPrefix}-page-size`} className="small text-body-secondary mb-0">
            Rows per page
          </label>
          <select
            id={`${idPrefix}-page-size`}
            className="form-select"
            style={{ width: "86px" }}
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setPage(1);
            }}
          >
            <option value={5}>5</option>
            <option value={10}>10</option>
            <option value={25}>25</option>
            <option value={50}>50</option>
          </select>
          <span className="small text-body-secondary num">
            {sortedRows.length === 0 ? 0 : startIdx + 1}-{Math.min(sortedRows.length, startIdx + pageSize)} of {sortedRows.length}
          </span>
        </div>

        <div className="d-flex gap-2">
          <button
            type="button"
            className="btn btn-outline-secondary"
            disabled={safePage <= 1}
            onClick={() => setPage(safePage - 1)}
          >
            Previous
          </button>
          <button
            type="button"
            className="btn btn-outline-secondary"
            disabled={safePage >= totalPages}
            onClick={() => setPage(safePage + 1)}
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
