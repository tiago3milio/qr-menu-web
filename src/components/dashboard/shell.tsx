"use client";

import { useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Menu, X } from "lucide-react";
import { SignOutButton } from "@/components/sign-out-button";

export type DashboardNavItem = {
  id: string;
  label: string;
  icon: ReactNode;
  description?: string;
};

export function DashboardShell({
  brand,
  brandHint,
  brandIcon,
  items,
  activeId,
  onNavigate,
  breadcrumbs,
  title,
  description,
  actions,
  footer,
  children,
}: {
  brand: string;
  brandHint?: string;
  brandIcon?: ReactNode;
  items: DashboardNavItem[];
  activeId: string;
  onNavigate: (id: string) => void;
  breadcrumbs: string[];
  title: string;
  description?: string;
  actions?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const active = items.find((item) => item.id === activeId) ?? items[0];

  function go(id: string) {
    onNavigate(id);
    setMobileOpen(false);
  }

  const nav = (
    <nav className="space-y-1">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          title={item.label}
          onClick={() => go(item.id)}
          className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm transition ${
            item.id === activeId ? "bg-emerald-500/15 text-emerald-200" : "text-slate-300 hover:bg-white/5"
          } ${collapsed ? "justify-center" : ""}`}
        >
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white/5">{item.icon}</span>
          {collapsed ? null : <span className="truncate">{item.label}</span>}
        </button>
      ))}
    </nav>
  );

  const sidebarWidth = collapsed ? "w-[76px]" : "w-[240px]";
  const contentOffset = collapsed ? "lg:pl-[76px]" : "lg:pl-[240px]";

  return (
    <div className="min-h-dvh bg-[#070b14] text-slate-100">
      <aside
        className={`fixed inset-y-0 left-0 z-30 hidden border-r border-white/10 bg-[#0c121c] lg:flex lg:flex-col ${sidebarWidth}`}
      >
        <div className={`flex items-center gap-3 border-b border-white/10 px-3 py-4 ${collapsed ? "justify-center" : ""}`}>
          <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-emerald-500/15 text-emerald-300">
            {brandIcon}
          </div>
          {collapsed ? null : (
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{brand}</p>
              {brandHint ? (
                <p className="truncate text-xs text-slate-500" suppressHydrationWarning>
                  {brandHint}
                </p>
              ) : null}
            </div>
          )}
        </div>
        <div className="flex-1 overflow-y-auto p-2">{nav}</div>
        <div className="space-y-2 border-t border-white/10 p-2">
          {footer}
          <button
            type="button"
            onClick={() => setCollapsed((value) => !value)}
            className="flex w-full items-center justify-center gap-2 rounded-xl px-2 py-2 text-xs text-slate-400 hover:bg-white/5"
            aria-label={collapsed ? "Expandir menu" : "Recolher menu"}
          >
            {collapsed ? <ChevronRight className="size-4" /> : <ChevronLeft className="size-4" />}
            {collapsed ? null : "Recolher"}
          </button>
        </div>
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button type="button" className="absolute inset-0 bg-black/60" aria-label="Fechar menu" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-[260px] flex-col border-r border-white/10 bg-[#0c121c]">
            <div className="flex items-center justify-between border-b border-white/10 px-3 py-4">
              <div className="flex items-center gap-3">
                <div className="grid size-9 place-items-center rounded-xl bg-emerald-500/15 text-emerald-300">{brandIcon}</div>
                <div>
                  <p className="text-sm font-semibold">{brand}</p>
                  {brandHint ? <p className="text-xs text-slate-500">{brandHint}</p> : null}
                </div>
              </div>
              <button type="button" className="grid size-9 place-items-center rounded-xl text-slate-300" onClick={() => setMobileOpen(false)}>
                <X className="size-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-2">{nav}</div>
            <div className="border-t border-white/10 p-2">{footer}</div>
          </aside>
        </div>
      ) : null}

      <div className={`flex min-h-dvh min-w-0 flex-col ${contentOffset}`}>
        <header className="sticky top-0 z-20 border-b border-white/10 bg-[#070b14]/90 backdrop-blur">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                className="grid size-9 place-items-center rounded-xl border border-white/10 text-slate-300 lg:hidden"
                onClick={() => setMobileOpen(true)}
                aria-label="Abrir menu"
              >
                <Menu className="size-4" />
              </button>
              <div className="min-w-0">
                <p className="truncate text-xs text-slate-500">{breadcrumbs.join(" › ")}</p>
                <h1 className="truncate text-lg font-semibold">{title || active?.label}</h1>
                {description || active?.description ? (
                  <p className="truncate text-sm text-slate-400">{description ?? active?.description}</p>
                ) : null}
              </div>
            </div>
            <div className="flex items-center gap-2">
              {actions}
              <SignOutButton />
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-5 sm:px-6">{children}</main>
      </div>
    </div>
  );
}
