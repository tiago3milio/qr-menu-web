"use client";

import { useMemo, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Inbox } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Skeleton } from "@/components/ui/skeleton";

export function DataTableToolbar({ children }: { children: ReactNode }) {
  return <div className="mb-4 flex flex-wrap items-center gap-2">{children}</div>;
}

export function DataTable({
  columns,
  rows,
  empty,
  emptyTitle,
  emptyDescription,
  emptyAction,
  loading = false,
  pageSize = 8,
}: {
  columns: { key: string; header: string; className?: string; align?: "left" | "right" }[];
  rows: { id: string; cells: Record<string, ReactNode> }[];
  empty?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
  loading?: boolean;
  pageSize?: number;
}) {
  const resetKey = `${rows.length}:${pageSize}`;
  const [pageState, setPageState] = useState({ page: 0, key: resetKey });
  const page = pageState.key === resetKey ? pageState.page : 0;
  const setPage = (updater: number | ((current: number) => number)) => {
    setPageState((prev) => {
      const base = prev.key === resetKey ? prev.page : 0;
      const next = typeof updater === "function" ? updater(base) : updater;
      return { page: next, key: resetKey };
    });
  };
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(page, totalPages - 1);
  const slice = useMemo(() => {
    const start = safePage * pageSize;
    return rows.slice(start, start + pageSize);
  }, [pageSize, rows, safePage]);

  return (
    <div className="dashboard-card overflow-hidden rounded-xl">
      <div className="overflow-x-auto">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-[var(--dash-card-border)] bg-[rgba(31,61,50,0.04)] text-[11px] uppercase tracking-[0.08em] text-[var(--ink-soft)]">
            <tr>
              {columns.map((column) => (
                <th
                  key={column.key}
                  className={`px-3 py-2.5 font-medium ${column.align === "right" ? "text-right" : ""} ${column.className ?? ""}`}
                >
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading
              ? Array.from({ length: Math.min(pageSize, 5) }).map((_, index) => (
                  <tr key={`skeleton-${index}`} className="border-b border-[var(--dash-card-border)] last:border-0">
                    {columns.map((column) => (
                      <td key={`${index}-${column.key}`} className="px-3 py-2.5">
                        <Skeleton className={`h-3.5 ${column.align === "right" ? "ml-auto w-16" : "w-3/4 max-w-[12rem]"}`} />
                      </td>
                    ))}
                  </tr>
                ))
              : slice.map((row) => (
                  <tr key={row.id} className="border-b border-[var(--dash-card-border)] last:border-0 hover:bg-[rgba(31,61,50,0.03)]">
                    {columns.map((column) => (
                      <td
                        key={`${row.id}-${column.key}`}
                        className={`px-3 py-2.5 align-middle ${column.align === "right" ? "text-right" : ""} ${column.className ?? ""}`}
                      >
                        {row.cells[column.key]}
                      </td>
                    ))}
                  </tr>
                ))}
          </tbody>
        </table>
      </div>
      {!loading && rows.length === 0 ? (
        <EmptyState
          variant="dashboard"
          icon={Inbox}
          title={emptyTitle ?? empty ?? "Sem resultados"}
          description={emptyDescription}
          action={emptyAction}
        />
      ) : null}
      {!loading && rows.length > pageSize ? (
        <div className="flex items-center justify-between gap-3 border-t border-[var(--dash-card-border)] px-4 py-3 text-xs text-[var(--ink-soft)]">
          <p>
            {safePage * pageSize + 1}–{Math.min(rows.length, (safePage + 1) * pageSize)} de {rows.length}
          </p>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={safePage === 0}
              onClick={() => setPage((value) => Math.max(0, value - 1))}
              className="grid size-8 place-items-center rounded-lg border border-[var(--dash-card-border)] disabled:opacity-40"
              aria-label="Página anterior"
            >
              <ChevronLeft className="size-4" />
            </button>
            <span className="px-2">
              {safePage + 1}/{totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages - 1}
              onClick={() => setPage((value) => Math.min(totalPages - 1, value + 1))}
              className="grid size-8 place-items-center rounded-lg border border-[var(--dash-card-border)] disabled:opacity-40"
              aria-label="Página seguinte"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function FilterChip({
  active,
  onClick,
  children,
  count,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
  count?: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
        active
          ? "bg-[var(--forest)] text-[var(--cream)]"
          : "border border-[var(--dash-card-border)] bg-white text-[var(--ink-soft)] hover:bg-[var(--cream)]"
      }`}
    >
      {children}
      {count !== undefined ? (
        <span
          className={`tabular-nums text-[10px] ${active ? "text-[var(--cream)]/80" : "text-[var(--ink-soft)]"}`}
        >
          {count}
        </span>
      ) : null}
    </button>
  );
}