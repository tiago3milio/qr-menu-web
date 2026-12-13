"use client";

import type { ReactNode } from "react";
import { MoreVertical } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const actionToneDark = {
  sky: "text-sky-200 data-[highlighted]:bg-sky-500/15 data-[highlighted]:text-sky-100",
  slate: "text-slate-100 data-[highlighted]:bg-white/10 data-[highlighted]:text-slate-50",
  emerald: "text-emerald-200 data-[highlighted]:bg-emerald-500/15 data-[highlighted]:text-emerald-100",
  amber: "text-amber-100 data-[highlighted]:bg-amber-500/15 data-[highlighted]:text-amber-50",
  violet: "text-violet-100 data-[highlighted]:bg-violet-500/15 data-[highlighted]:text-violet-100",
  rose: "text-rose-200 data-[highlighted]:bg-rose-500/15 data-[highlighted]:text-rose-100",
} as const;

const actionToneDashboard = {
  sky: "text-sky-800 data-[highlighted]:bg-sky-50 data-[highlighted]:text-sky-900",
  slate: "text-[var(--ink)] data-[highlighted]:bg-[var(--cream)] data-[highlighted]:text-[var(--ink)]",
  emerald: "text-emerald-800 data-[highlighted]:bg-emerald-50 data-[highlighted]:text-emerald-900",
  amber: "text-amber-900 data-[highlighted]:bg-amber-50 data-[highlighted]:text-amber-950",
  violet: "text-violet-800 data-[highlighted]:bg-violet-50 data-[highlighted]:text-violet-900",
  rose: "text-rose-700 data-[highlighted]:bg-rose-50 data-[highlighted]:text-rose-900",
} as const;

export function MenuAction({
  tone,
  disabled,
  onClick,
  children,
  variant = "dark",
}: {
  tone: keyof typeof actionToneDark;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
  variant?: "dashboard" | "dark";
}) {
  const palette = variant === "dashboard" ? actionToneDashboard : actionToneDark;
  return (
    <DropdownMenuItem
      disabled={disabled}
      variant={tone === "rose" ? "destructive" : "default"}
      className={`cursor-pointer focus:bg-transparent focus:text-inherit ${palette[tone]}`}
      onSelect={() => onClick()}
    >
      {children}
    </DropdownMenuItem>
  );
}

export function MenuDivider({ variant = "dark" }: { variant?: "dashboard" | "dark" }) {
  return (
    <DropdownMenuSeparator className={variant === "dashboard" ? "bg-[var(--dash-card-border)]" : "bg-white/10"} />
  );
}

export function RowMenu({
  busy = false,
  children,
  variant = "dark",
}: {
  busy?: boolean;
  children: ReactNode;
  variant?: "dashboard" | "dark";
}) {
  const triggerClass =
    variant === "dashboard"
      ? "text-[var(--ink-soft)] hover:bg-[rgba(31,61,50,0.06)] hover:text-[var(--ink)]"
      : "text-slate-400 hover:bg-white/5 hover:text-slate-100";
  const menuClass =
    variant === "dashboard"
      ? "w-48 border-[var(--dash-card-border)] bg-white p-1.5 text-[var(--ink)] shadow-lg ring-1 ring-[var(--dash-card-border)]"
      : "w-48 border-white/10 bg-[#162033] p-1.5 text-slate-100 shadow-xl ring-1 ring-white/10";
  const spinnerBorder = variant === "dashboard" ? "border-[var(--ink-soft)]" : "border-slate-400";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          disabled={busy}
          aria-label="Mostrar opções"
          className={triggerClass}
        >
          {busy ? (
            <span
              className={`size-3.5 animate-spin rounded-full border border-t-transparent ${spinnerBorder}`}
              aria-hidden
            />
          ) : (
            <MoreVertical className="size-4" />
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className={menuClass}>
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}