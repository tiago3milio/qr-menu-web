"use client";

import type { ReactNode } from "react";
import { Minus, Plus } from "lucide-react";
import type { MenuItem } from "@/lib/types";

export function DishArt({ item, unavailable }: { item: MenuItem; unavailable: boolean }) {
  if (item.imageUrl) {
    return (
      <div
        role="img"
        aria-label={item.name}
        className={`size-28 rounded-xl bg-cover bg-center ${unavailable ? "opacity-50 grayscale" : ""}`}
        style={{ backgroundImage: `url("${item.imageUrl}")` }}
      />
    );
  }
  return (
    <div className={`grid size-28 place-items-center rounded-xl bg-gray-100 text-2xl font-semibold text-gray-400 dark:bg-white/10 dark:text-white/70 ${unavailable ? "opacity-50" : ""}`}>
      {item.name.slice(0, 1)}
    </div>
  );
}

export function QuantityControl({
  quantity,
  disabled,
  onAdd,
  onRemove,
  themed = false,
}: {
  quantity: number;
  disabled: boolean;
  onAdd: () => void;
  onRemove: () => void;
  themed?: boolean;
}) {
  const open = quantity > 0;
  const shell = themed
    ? "bg-[color-mix(in_srgb,var(--menu-accent,#10b981)_18%,white)] text-[var(--menu-primary,#1f3d32)] dark:bg-[color-mix(in_srgb,var(--menu-accent,#10b981)_22%,transparent)] dark:text-white"
    : "bg-gray-100 text-black dark:bg-white/10 dark:text-white";
  return (
    <div className={`flex h-8 items-center overflow-hidden rounded-full transition-[width] duration-200 ease-out ${shell} ${open ? "w-[5.5rem]" : "w-8"}`}>
      {open ? (
        <>
          <button type="button" aria-label="Diminuir" onClick={onRemove} className="grid size-8 shrink-0 place-items-center">
            <Minus className="size-3.5" />
          </button>
          <span className="w-6 text-center text-sm font-semibold tabular-nums">{quantity}</span>
          <button type="button" aria-label="Aumentar" onClick={onAdd} disabled={disabled} className="grid size-8 shrink-0 place-items-center disabled:opacity-40">
            <Plus className="size-3.5" />
          </button>
        </>
      ) : (
        <button type="button" aria-label="Adicionar" onClick={onAdd} disabled={disabled} className="grid size-8 place-items-center disabled:opacity-40">
          <Plus className="size-4" />
        </button>
      )}
    </div>
  );
}

export function CategoryTab({
  active,
  onClick,
  pressed,
  children,
  themed = false,
}: {
  active: boolean;
  onClick: () => void;
  pressed?: boolean;
  children: ReactNode;
  themed?: boolean;
}) {
  const activeClass = themed
    ? "border-[var(--menu-primary,#1f3d32)] text-[var(--menu-primary,#1f3d32)] dark:border-[var(--menu-accent,#10b981)] dark:text-white"
    : "border-black text-black dark:border-white dark:text-white";
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={pressed}
      className={`shrink-0 whitespace-nowrap border-b-2 px-3 py-3 text-sm ${active ? activeClass : "border-transparent text-gray-500"}`}
    >
      <span className={`inline-flex items-center gap-1 ${active ? "font-bold" : "font-medium"}`}>{children}</span>
    </button>
  );
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "danger" | "warn" }) {
  const color =
    tone === "danger"
      ? "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-200"
      : tone === "warn"
        ? "bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-100"
        : "bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-slate-300";
  return <span className={`rounded-full px-2 py-0.5 text-[11px] ${color}`}>{children}</span>;
}
