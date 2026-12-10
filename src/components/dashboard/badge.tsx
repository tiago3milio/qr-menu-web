const tones = {
  emerald: "border-emerald-500/20 bg-emerald-500/10 text-emerald-300",
  amber: "border-amber-500/20 bg-amber-500/10 text-amber-200",
  rose: "border-rose-500/20 bg-rose-500/10 text-rose-300",
  sky: "border-sky-500/20 bg-sky-500/10 text-sky-300",
  violet: "border-violet-500/20 bg-violet-500/10 text-violet-300",
  slate: "border-white/10 bg-white/5 text-slate-400",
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
