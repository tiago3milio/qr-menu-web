import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";

export function KpiCard({
  label,
  value,
  hint,
  trend,
  icon,
  loading = false,
}: {
  label: string;
  value: string;
  hint?: string;
  trend?: { label: string; tone?: "up" | "down" | "flat" };
  icon?: ReactNode;
  loading?: boolean;
}) {
  const tone =
    trend?.tone === "up" ? "text-emerald-300" : trend?.tone === "down" ? "text-rose-300" : "text-slate-500";
  return (
    <article className="rounded-xl border border-white/10 bg-[#0c121c] p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-slate-500">{label}</p>
        {icon ? <span className="text-slate-500">{icon}</span> : null}
      </div>
      {loading ? (
        <Skeleton className="mt-3 h-8 w-24" />
      ) : (
        <p className="mt-3 text-2xl font-semibold tracking-tight tabular-nums text-slate-50">{value}</p>
      )}
      {loading ? (
        <Skeleton className="mt-2 h-3 w-28" />
      ) : trend ? (
        <p className={`mt-2 text-xs ${tone}`}>{trend.label}</p>
      ) : null}
      {!loading && hint && !trend ? <p className="mt-2 text-xs text-slate-500">{hint}</p> : null}
    </article>
  );
}
