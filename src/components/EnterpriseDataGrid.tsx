"use client";

import { Suspense, useMemo, useState, type ReactNode } from "react";
import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type RowSelectionState,
  type SortingState,
} from "@tanstack/react-table";
import { useQueryState } from "nuqs";
import { ArrowUpDown, Download, Search, X } from "lucide-react";
import { exportRowsToCsv } from "./CrudTableControls";

export interface GridFilterOption {
  value: string;
  label: string;
}

export interface EnterpriseDataGridProps<T extends object> {
  id: string;
  caption: string;
  data: T[];
  columns: ColumnDef<T, unknown>[];
  searchPlaceholder?: string;
  searchLabel?: string;
  filterKey?: string;
  filterLabel?: string;
  filterOptions?: GridFilterOption[];
  getFilterValue?: (row: T) => string;
  getSearchText?: (row: T) => string;
  exportFilename?: string;
  exportHeaders?: string[];
  getExportRow?: (row: T) => Array<string | number>;
  bulkActionLabel?: string;
  onBulkAction?: (selectedRows: T[]) => void;
  defaultPageSize?: number;
  emptyMessage?: string;
  toolbarExtra?: ReactNode;
}

function EnterpriseDataGridInner<T extends object>({
  id,
  caption,
  data,
  columns,
  searchPlaceholder = "Search rows...",
  searchLabel = "Search",
  filterKey,
  filterLabel = "Filter",
  filterOptions,
  getFilterValue,
  getSearchText,
  exportFilename,
  exportHeaders,
  getExportRow,
  bulkActionLabel,
  onBulkAction,
  defaultPageSize = 5,
  emptyMessage = "No matching rows found.",
  toolbarExtra,
}: EnterpriseDataGridProps<T>) {
  const [searchQuery, setSearchQuery] = useQueryState(`${id}_q`, { defaultValue: "" });
  const [filterVal, setFilterVal] = useQueryState(`${id}_${filterKey ?? "f"}`, { defaultValue: "ALL" });
  const [sorting, setSorting] = useState<SortingState>([]);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});

  const filteredData = useMemo(() => {
    const q = (searchQuery ?? "").trim().toLowerCase();
    return data.filter((row) => {
      const matchText = !q || (getSearchText ? getSearchText(row) : JSON.stringify(row)).toLowerCase().includes(q);
      const matchFilter = !filterOptions || !getFilterValue || filterVal === "ALL" || getFilterValue(row) === filterVal;
      return matchText && matchFilter;
    });
  }, [data, searchQuery, filterVal, getSearchText, getFilterValue, filterOptions]);

  const tableColumns = useMemo<ColumnDef<T, unknown>[]>(() => {
    const selectCol: ColumnDef<T, unknown> = {
      id: "_select",
      enableSorting: false,
      header: ({ table }) => (
        <input
          type="checkbox"
          className="form-check-input"
          aria-label="Select all rows"
          checked={table.getIsAllPageRowsSelected()}
          onChange={table.getToggleAllPageRowsSelectedHandler()}
        />
      ),
      cell: ({ row }) => (
        <input
          type="checkbox"
          className="form-check-input"
          aria-label="Select row"
          checked={row.getIsSelected()}
          onChange={row.getToggleSelectedHandler()}
        />
      ),
    };
    return onBulkAction || exportHeaders ? [selectCol, ...columns] : columns;
  }, [columns, onBulkAction, exportHeaders]);

  const table = useReactTable({
    data: filteredData,
    columns: tableColumns,
    state: { sorting, rowSelection },
    onSortingChange: setSorting,
    onRowSelectionChange: setRowSelection,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: defaultPageSize } },
  });

  const selectedRows = table.getSelectedRowModel().rows.map((r) => r.original);

  const resetFilters = () => {
    void setSearchQuery("");
    void setFilterVal("ALL");
  };

  return (
    <div>
      <div className="row g-2 align-items-end mb-3">
        <div className="col-12 col-md-4">
          <label htmlFor={`${id}-search`} className="form-label small fw-semibold mb-1">
            {searchLabel}
          </label>
          <div className="input-group">
            <span className="input-group-text bg-body-tertiary" aria-hidden="true">
              <Search size={16} />
            </span>
            <input
              id={`${id}-search`}
              type="search"
              className="form-control"
              placeholder={searchPlaceholder}
              value={searchQuery ?? ""}
              onChange={(e) => {
                void setSearchQuery(e.target.value);
                table.setPageIndex(0);
              }}
            />
            {searchQuery && (
              <button
                type="button"
                className="btn btn-outline-secondary"
                aria-label="Clear search"
                onClick={() => void setSearchQuery("")}
              >
                <X size={16} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {filterOptions && filterOptions.length > 0 && (
          <div className="col-6 col-md-3">
            <label htmlFor={`${id}-filter`} className="form-label small fw-semibold mb-1">
              {filterLabel}
            </label>
            <select
              id={`${id}-filter`}
              className="form-select"
              value={filterVal ?? "ALL"}
              onChange={(e) => {
                void setFilterVal(e.target.value);
                table.setPageIndex(0);
              }}
            >
              {filterOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="col-12 col-md ms-md-auto d-flex flex-wrap align-items-center justify-content-md-end gap-2">
          <span className="small text-body-secondary num">
            Showing {filteredData.length} of {data.length}
          </span>
          {toolbarExtra}
          {exportFilename && exportHeaders && getExportRow && (
            <button
              type="button"
              className="btn btn-outline-secondary"
              onClick={() => exportRowsToCsv(exportFilename, exportHeaders, filteredData.map(getExportRow))}
            >
              <Download size={16} aria-hidden="true" />
              <span>Export CSV</span>
            </button>
          )}
        </div>
      </div>

      {selectedRows.length > 0 && (
        <div className="st-bulk-bar" role="status">
          <span className="fw-semibold num">{selectedRows.length} row(s) selected</span>
          <div className="d-flex flex-wrap gap-2">
            {onBulkAction && bulkActionLabel && (
              <button
                type="button"
                className="btn btn-outline-secondary"
                onClick={() => {
                  onBulkAction(selectedRows);
                  setRowSelection({});
                }}
              >
                {bulkActionLabel}
              </button>
            )}
            {exportFilename && exportHeaders && getExportRow && (
              <button
                type="button"
                className="btn btn-outline-secondary"
                onClick={() => exportRowsToCsv(`selected-${exportFilename}`, exportHeaders, selectedRows.map(getExportRow))}
              >
                Export Selected
              </button>
            )}
            <button type="button" className="btn btn-outline-secondary" onClick={() => setRowSelection({})}>
              Clear
            </button>
          </div>
        </div>
      )}

      <div className="table-responsive border rounded" tabIndex={0}>
        <table className="table table-hover align-middle mb-0">
          <caption className="visually-hidden">{caption}</caption>
          <thead>
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((header) => {
                  const canSort = header.column.getCanSort();
                  const sortDir = header.column.getIsSorted();
                  return (
                    <th
                      key={header.id}
                      scope="col"
                      aria-sort={sortDir === "asc" ? "ascending" : sortDir === "desc" ? "descending" : "none"}
                    >
                      {header.isPlaceholder ? null : canSort ? (
                        <button
                          type="button"
                          className="btn btn-link p-0 text-decoration-none text-reset fw-semibold d-inline-flex align-items-center gap-1"
                          style={{ minHeight: "36px" }}
                          onClick={header.column.getToggleSortingHandler()}
                        >
                          <span>{flexRender(header.column.columnDef.header, header.getContext())}</span>
                          <ArrowUpDown size={13} aria-hidden="true" />
                        </button>
                      ) : (
                        flexRender(header.column.columnDef.header, header.getContext())
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.length === 0 ? (
              <tr>
                <td colSpan={tableColumns.length} className="text-center py-4 text-body-secondary">
                  <div className="mb-2">{emptyMessage}</div>
                  <button type="button" className="btn btn-outline-secondary" onClick={resetFilters}>
                    Reset filters
                  </button>
                </td>
              </tr>
            ) : (
              table.getRowModel().rows.map((row) => (
                <tr key={row.id}>
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 pt-3 border-top mt-2">
        <div className="d-flex align-items-center gap-2">
          <label htmlFor={`${id}-pagesize`} className="small text-body-secondary mb-0">
            Rows per page
          </label>
          <select
            id={`${id}-pagesize`}
            className="form-select"
            style={{ width: "86px" }}
            value={table.getState().pagination.pageSize}
            onChange={(e) => table.setPageSize(Number(e.target.value))}
          >
            <option value={5}>5</option>
            <option value={10}>10</option>
            <option value={25}>25</option>
          </select>
          <span className="small text-body-secondary num">
            Page {table.getState().pagination.pageIndex + 1} of {Math.max(1, table.getPageCount())}
          </span>
        </div>

        <div className="d-flex gap-2">
          <button
            type="button"
            className="btn btn-outline-secondary"
            disabled={!table.getCanPreviousPage()}
            onClick={() => table.previousPage()}
          >
            Previous
          </button>
          <button
            type="button"
            className="btn btn-outline-secondary"
            disabled={!table.getCanNextPage()}
            onClick={() => table.nextPage()}
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}

export function EnterpriseDataGrid<T extends object>(props: EnterpriseDataGridProps<T>) {
  return (
    <Suspense fallback={<div className="p-3 text-body-secondary small">Loading table...</div>}>
      <EnterpriseDataGridInner {...props} />
    </Suspense>
  );
}
