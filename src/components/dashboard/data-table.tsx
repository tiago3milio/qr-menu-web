"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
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
  const [page, setPage] = useState(0);
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(page, totalPages - 1);
  const slice = useMemo(() => {
    const start = safePage * pageSize;
    return rows.slice(start, start + pageSize);
  }, [pageSize, rows, safePage]);

  useEffect(() => {
    setPage(0);
  }, [rows.length, pageSize]);

  return (
    <div className="overflow-hidden rounded-xl border border-white/10 bg-[#0c121c]">
      <div className="overflow-x-auto">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-white/10 bg-white/[0.02] text-[11px] uppercase tracking-[0.08em] text-slate-500">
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
                  <tr key={`skeleton-${index}`} className="border-b border-white/5 last:border-0">
                    {columns.map((column) => (
                      <td key={`${index}-${column.key}`} className="px-3 py-2.5">
                        <Skeleton className={`h-3.5 ${column.align === "right" ? "ml-auto w-16" : "w-3/4 max-w-[12rem]"}`} />
                      </td>
                    ))}
                  </tr>
                ))
              : slice.map((row) => (
                  <tr key={row.id} className="border-b border-white/5 last:border-0 hover:bg-white/[0.03]">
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
          icon={Inbox}
          title={emptyTitle ?? empty ?? "Sem resultados"}
          description={emptyDescription}
          action={emptyAction}
        />
      ) : null}
      {!loading && rows.length > pageSize ? (
        <div className="flex items-center justify-between gap-3 border-t border-white/10 px-4 py-3 text-xs text-slate-400">
          <p>
            {safePage * pageSize + 1}–{Math.min(rows.length, (safePage + 1) * pageSize)} de {rows.length}
          </p>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={safePage === 0}
              onClick={() => setPage((value) => Math.max(0, value - 1))}
              className="grid size-8 place-items-center rounded-lg border border-white/10 disabled:opacity-40"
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
              className="grid size-8 place-items-center rounded-lg border border-white/10 disabled:opacity-40"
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
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
        active ? "bg-emerald-500 text-slate-950" : "border border-white/10 bg-transparent text-slate-400 hover:bg-white/5 hover:text-slate-200"
      }`}
    >
      {children}
    </button>
  );
}
