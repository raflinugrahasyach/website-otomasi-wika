"use client";
import * as React from "react";
import {
  flexRender, getCoreRowModel, getFilteredRowModel, getPaginationRowModel, getSortedRowModel, useReactTable,
  type ColumnDef, type ColumnFiltersState, type FilterFn, type SortingState, type VisibilityState,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Rows3, Rows4, Search } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button, EmptyState } from "@/components/ui/ui";
import { fmtNum } from "@/lib/format";

declare module "@tanstack/react-table" {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TData, TValue> {
    className?: string;
    headerClassName?: string;
    sticky?: boolean;
    stickyLeft?: number;
  }
}

export interface DataTableProps<T> {
  columns: ColumnDef<T, unknown>[];
  data: T[];
  /** text used for the quick search (lower-cased haystack for the row) */
  searchText?: (row: T) => string;
  searchPlaceholder?: string;
  columnFilters?: ColumnFiltersState;
  columnVisibility?: VisibilityState;
  pageSize?: number;
  emptyText?: string;
  toolbar?: React.ReactNode;
  maxHeight?: string;
  getRowId?: (row: T, index: number) => string;
  rowClassName?: (row: T) => string | undefined;
  footer?: React.ReactNode;
  defaultSorting?: SortingState;
}

const EMPTY_FILTERS: ColumnFiltersState = [];
const EMPTY_VISIBILITY: VisibilityState = {};

export function DataTable<T>({
  columns, data, searchText, searchPlaceholder = "Cari…", columnFilters, columnVisibility, pageSize = 25, emptyText = "Tidak ada data",
  toolbar, maxHeight = "calc(100vh - 16rem)", getRowId, rowClassName, footer, defaultSorting,
}: DataTableProps<T>) {
  const [sorting, setSorting] = React.useState<SortingState>(defaultSorting ?? []);
  const [q, setQ] = React.useState("");
  const [dense, setDense] = React.useState(true);

  const globalFilterFn: FilterFn<T> = React.useCallback(
    (row, _col, value) => (searchText ? searchText(row.original).toLowerCase().includes(String(value).toLowerCase()) : true),
    [searchText],
  );

  const table = useReactTable({
    data, columns,
    state: { sorting, globalFilter: q, columnFilters: columnFilters ?? EMPTY_FILTERS, columnVisibility: columnVisibility ?? EMPTY_VISIBILITY },
    onSortingChange: setSorting,
    globalFilterFn,
    getRowId,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize } },
    autoResetPageIndex: true,
  });

  const pg = table.getState().pagination;
  const total = table.getFilteredRowModel().rows.length;
  const from = total === 0 ? 0 : pg.pageIndex * pg.pageSize + 1;
  const to = Math.min(total, (pg.pageIndex + 1) * pg.pageSize);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2.5">
        {searchText ? (
          <div className="relative min-w-[11rem] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <input
              value={q} onChange={(e) => setQ(e.target.value)} placeholder={searchPlaceholder} aria-label="Pencarian cepat"
              className="focus-ring min-h-[44px] w-full rounded-md border border-line bg-surface pl-8 pr-3 text-sm md:min-h-9"
            />
          </div>
        ) : null}
        {toolbar}
        <div className="ml-auto flex items-center gap-1">
          <Button variant="ghost" size="icon" onClick={() => setDense((d) => !d)} aria-label="Ubah kerapatan tabel" title={dense ? "Mode nyaman" : "Mode ringkas"}>
            {dense ? <Rows4 className="size-4" /> : <Rows3 className="size-4" />}
          </Button>
        </div>
      </div>

      <div className="overflow-auto" style={{ maxHeight }}>
        <table className="w-full border-separate border-spacing-0 text-xs">
          <thead className="sticky top-0 z-20">
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((h) => {
                  if (h.isPlaceholder && h.depth > 0 && !h.column.columns.length && h.subHeaders.length === 0 && h.placeholderId) {
                    // leaf placeholder under a spanning group — rendered as empty to keep the grid
                  }
                  const meta = h.column.columnDef.meta;
                  const canSort = h.column.getCanSort() && !h.isPlaceholder && h.subHeaders.length === 0;
                  const sorted = h.column.getIsSorted();
                  return (
                    <th
                      key={h.id} colSpan={h.colSpan} rowSpan={h.isPlaceholder ? 1 : undefined}
                      style={meta?.sticky ? { left: meta.stickyLeft ?? 0 } : undefined}
                      className={cn(
                        "whitespace-nowrap border-b border-r border-line bg-slate-50 px-2 py-2 text-left text-[11px] font-bold uppercase tracking-wide text-slate-600 last:border-r-0",
                        h.colSpan > 1 && "bg-navy text-center text-white",
                        meta?.sticky && "sticky z-30",
                        meta?.headerClassName,
                      )}
                    >
                      {h.isPlaceholder ? null : canSort ? (
                        <button className="focus-ring inline-flex items-center gap-1 uppercase" onClick={h.column.getToggleSortingHandler()}>
                          {flexRender(h.column.columnDef.header, h.getContext())}
                          {sorted === "asc" ? <ArrowUp className="size-3 text-wika" /> : sorted === "desc" ? <ArrowDown className="size-3 text-wika" /> : <ArrowUpDown className="size-3 opacity-30" />}
                        </button>
                      ) : (
                        flexRender(h.column.columnDef.header, h.getContext())
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => (
              <tr key={row.id} className={cn("group hover:bg-hover", rowClassName?.(row.original))}>
                {row.getVisibleCells().map((cell) => {
                  const meta = cell.column.columnDef.meta;
                  return (
                    <td
                      key={cell.id}
                      style={meta?.sticky ? { left: meta.stickyLeft ?? 0 } : undefined}
                      className={cn(
                        "border-b border-r border-line/70 bg-surface align-top last:border-r-0 group-hover:bg-hover",
                        dense ? "px-2 py-1.5" : "px-2.5 py-3",
                        meta?.sticky && "sticky z-10",
                        meta?.className,
                      )}
                    >
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
          {footer ? <tfoot className="sticky bottom-0 z-20">{footer}</tfoot> : null}
        </table>
        {total === 0 ? <EmptyState icon={<Search className="size-8" />} title={emptyText} hint="Ubah kata kunci atau filter." /> : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-2 text-xs text-muted">
        <span className="num">{fmtNum(from)}–{fmtNum(to)} dari {fmtNum(total)} baris</span>
        <div className="flex items-center gap-1">
          <select
            aria-label="Baris per halaman" value={pg.pageSize} onChange={(e) => table.setPageSize(Number(e.target.value))}
            className="focus-ring num min-h-[36px] rounded border border-line bg-surface px-1.5 text-xs"
          >
            {[10, 25, 50, 100].map((n) => <option key={n} value={n}>{n} / hlm</option>)}
          </select>
          <Button variant="outline" size="icon" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()} aria-label="Halaman sebelumnya"><ChevronLeft className="size-4" /></Button>
          <span className="num px-1">{pg.pageIndex + 1} / {Math.max(1, table.getPageCount())}</span>
          <Button variant="outline" size="icon" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()} aria-label="Halaman berikutnya"><ChevronRight className="size-4" /></Button>
        </div>
      </div>
    </div>
  );
}
