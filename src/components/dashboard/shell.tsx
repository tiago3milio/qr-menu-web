"use client";

import { useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Menu, X } from "lucide-react";
import { EstablishmentLogo } from "@/components/establishment-logo";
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
  brandBadge,
  brandIcon,
  brandLogoUrl,
  brandPrimaryColor,
  items,
  activeId,
  onNavigate,
  breadcrumbs,
  title,
  description,
  displayTitle = true,
  actions,
  footer,
  children,
}: {
  brand: string;
  brandHint?: string;
  brandBadge?: string;
  brandIcon?: ReactNode;
  brandLogoUrl?: string | null;
  brandPrimaryColor?: string | null;
  items: DashboardNavItem[];
  activeId: string;
  onNavigate: (id: string) => void;
  breadcrumbs: string[];
  title: string;
  description?: string;
  displayTitle?: boolean;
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
          data-active={item.id === activeId}
          className={`dashboard-nav-btn flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm transition ${
            collapsed ? "justify-center" : ""
          }`}
        >
          <span className="dashboard-nav-icon grid size-8 shrink-0 place-items-center rounded-lg">{item.icon}</span>
          {collapsed ? null : <span className="truncate">{item.label}</span>}
        </button>
      ))}
    </nav>
  );

  const sidebarWidth = collapsed ? "w-[76px]" : "w-[240px]";
  const contentOffset = collapsed ? "lg:pl-[76px]" : "lg:pl-[240px]";

  const brandMark = (
    <EstablishmentLogo
      name={brand}
      logoUrl={brandLogoUrl}
      size="sm"
      rounded="xl"
      tone="dark"
      primaryColor={brandPrimaryColor}
      fallbackIcon={brandIcon}
    />
  );

  return (
    <div className="dashboard min-h-dvh">
      <aside
        className={`dashboard-sidebar fixed inset-y-0 left-0 z-30 hidden border-r lg:flex lg:flex-col ${sidebarWidth}`}
      >
        <div className={`flex items-center gap-3 border-b border-[var(--dash-sidebar-border)] px-3 py-4 ${collapsed ? "justify-center" : ""}`}>
          {brandMark}
          {collapsed ? null : (
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[#f4f7f2]">{brand}</p>
              {brandBadge ? (
                <span className="mt-1 inline-flex items-center rounded-full border border-emerald-300/25 bg-emerald-400/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-emerald-200">
                  {brandBadge}
                </span>
              ) : brandHint ? (
                <p className="truncate text-xs text-[rgba(244,247,242,0.55)]" suppressHydrationWarning>
                  {brandHint}
                </p>
              ) : null}
            </div>
          )}
        </div>
        <div className="flex-1 overflow-y-auto p-2">{nav}</div>
        <div className="space-y-2 border-t border-[var(--dash-sidebar-border)] p-2">
          {footer}
          <button
            type="button"
            onClick={() => setCollapsed((value) => !value)}
            className="dashboard-nav-btn flex w-full items-center justify-center gap-2 rounded-xl px-2 py-2 text-xs"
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
          <aside className="dashboard-sidebar absolute inset-y-0 left-0 flex w-[260px] flex-col border-r">
            <div className="flex items-center justify-between border-b border-[var(--dash-sidebar-border)] px-3 py-4">
              <div className="flex items-center gap-3">
                {brandMark}
                <div>
                  <p className="text-sm font-semibold text-[#f4f7f2]">{brand}</p>
                  {brandBadge ? (
                    <span className="mt-1 inline-flex items-center rounded-full border border-emerald-300/25 bg-emerald-400/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-emerald-200">
                      {brandBadge}
                    </span>
                  ) : brandHint ? (
                    <p className="text-xs text-[rgba(244,247,242,0.55)]">{brandHint}</p>
                  ) : null}
                </div>
              </div>
              <button type="button" className="dashboard-nav-btn grid size-9 place-items-center rounded-xl" onClick={() => setMobileOpen(false)}>
                <X className="size-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-2">{nav}</div>
            <div className="border-t border-[var(--dash-sidebar-border)] p-2">{footer}</div>
          </aside>
        </div>
      ) : null}

      <div className={`flex min-h-dvh min-w-0 flex-col ${contentOffset}`}>
        <header className="dashboard-header sticky top-0 z-20 border-b">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                className="grid size-9 shrink-0 place-items-center rounded-xl border border-[var(--dash-card-border)] bg-white text-[var(--ink)] lg:!hidden"
                onClick={() => setMobileOpen(true)}
                aria-label="Abrir menu"
              >
                <Menu className="size-4" />
              </button>
              <EstablishmentLogo
                name={brand}
                logoUrl={brandLogoUrl}
                size="md"
                rounded="lg"
                primaryColor={brandPrimaryColor}
                className="hidden shrink-0 sm:flex sm:items-center sm:justify-center"
                fallbackIcon={brandIcon}
              />
              <div className="min-w-0">
                <p className="dashboard-crumb truncate text-xs">{breadcrumbs.join(" › ")}</p>
                <h1
                  className={`display truncate font-[560] ${displayTitle ? "text-2xl" : "text-lg font-semibold"}`}
                >
                  {title || active?.label}
                </h1>
                {description || active?.description ? (
                  <p className="dashboard-lead truncate text-sm">{description ?? active?.description}</p>
                ) : null}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {actions}
              <SignOutButton />
            </div>
          </div>
        </header>
        <main className="dashboard-main mx-auto w-full max-w-[1600px] flex-1 px-4 py-5 sm:px-6">{children}</main>
      </div>
    </div>
  );
}