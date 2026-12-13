import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  variant = "dashboard",
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  variant?: "dashboard" | "dark";
}) {
  const iconWrap =
    variant === "dashboard"
      ? "dashboard-empty-icon grid size-12 place-items-center rounded-2xl"
      : "grid size-12 place-items-center rounded-2xl border border-white/10 bg-white/5 text-emerald-300";
  const titleClass =
    variant === "dashboard" ? "text-base font-semibold text-[var(--ink)]" : "text-base font-semibold text-slate-100";
  const descClass = variant === "dashboard" ? "text-sm text-[var(--ink-soft)]" : "text-sm text-slate-400";

  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
      <div className={iconWrap}>
        <Icon className="size-5" aria-hidden />
      </div>
      <div className="max-w-sm space-y-1">
        <h3 className={titleClass}>{title}</h3>
        {description ? <p className={descClass}>{description}</p> : null}
      </div>
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  );
}