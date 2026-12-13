const tones = {
  emerald: "border-emerald-600/25 bg-emerald-50 text-emerald-800",
  amber: "border-amber-500/30 bg-amber-50 text-amber-900",
  rose: "border-rose-500/25 bg-rose-50 text-rose-800",
  sky: "border-sky-500/25 bg-sky-50 text-sky-900",
  violet: "border-violet-500/25 bg-violet-50 text-violet-900",
  slate: "border-[var(--dash-card-border)] bg-[rgba(31,61,50,0.06)] text-[var(--ink-soft)]",
} as const;

export function StatusBadge({
  children,
  tone = "slate",
}: {
  children: React.ReactNode;
  tone?: keyof typeof tones;
}) {
  return (
    <span
      className={`inline-flex h-5 items-center rounded-md border px-1.5 text-[11px] font-medium tracking-wide ${tones[tone]}`}
    >
      {children}
    </span>
  );
}
