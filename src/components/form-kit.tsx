import type { ButtonHTMLAttributes } from "react";

const variants = {
  primary: "bg-emerald-500 text-slate-950 hover:bg-emerald-400",
  amber: "bg-amber-500 text-slate-950 hover:bg-amber-400",
  ghost: "border border-white/10 bg-white/5 text-slate-100 hover:bg-white/10",
  danger: "bg-rose-500/15 text-rose-200 hover:bg-rose-500/25",
} as const;

const sizes = {
  md: "px-4 py-2.5 text-sm",
  sm: "px-3 py-1.5 text-xs",
} as const;

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof variants; size?: keyof typeof sizes }) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    />
  );
}

export function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block text-sm text-slate-300">
      <span className="mb-1.5 block">{label}</span>
      {children}
    </label>
  );
}

export const controlClass =
  "w-full rounded-xl border border-white/10 bg-[#0c1422] px-3 py-2.5 text-sm text-white outline-none ring-emerald-500/40 placeholder:text-slate-500 focus:ring-2";
