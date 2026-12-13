import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";

export function KpiCard({
  label,
  value,
  hint,
  trend,
  icon,
  loading = false,
  emphasis = false,
}: {
  label: string;
  value: string;
  hint?: string;
  trend?: { label: string; tone?: "up" | "down" | "flat" };
  icon?: ReactNode;
  loading?: boolean;
  emphasis?: boolean;
}) {
  const trendTone =
    trend?.tone === "up"
      ? "text-emerald-700"
      : trend?.tone === "down"
        ? "text-rose-600"
        : "text-[var(--ink-soft)]";
  return (
    <article
      className={`dashboard-card rounded-xl p-4 ${emphasis ? "border-[var(--forest)]/20 shadow-sm ring-1 ring-[var(--forest)]/10" : ""}`}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--ink-soft)]">{label}</p>
        {icon ? <span className="text-[var(--ink-soft)]">{icon}</span> : null}
      </div>
      {loading ? (
        <Skeleton className="mt-3 h-8 w-24" />
      ) : (
        <p className={`mt-3 font-semibold tracking-tight tabular-nums text-[var(--ink)] ${emphasis ? "text-3xl" : "text-2xl"}`}>
          {value}
        </p>
      )}
      {loading ? (
        <Skeleton className="mt-2 h-3 w-28" />
      ) : trend ? (
        <p className={`mt-2 text-xs ${trendTone}`}>{trend.label}</p>
      ) : null}
      {!loading && hint && !trend ? <p className="mt-2 text-xs text-[var(--ink-soft)]">{hint}</p> : null}
    </article>
  );
}

export function KpiStripItem({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-0.5 border-[var(--dash-card-border)] px-3 py-2 first:pl-0 last:pr-0 sm:border-r sm:last:border-r-0">
      <p className="truncate text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--ink-soft)]">{label}</p>
      <p className="text-lg font-semibold tabular-nums text-[var(--ink)]">{value}</p>
    </div>
  );
}