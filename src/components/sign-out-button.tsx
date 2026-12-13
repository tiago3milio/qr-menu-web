"use client";

import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, LogOut, User } from "lucide-react";
import { useRouter } from "next/navigation";
import { roleLabel } from "@/lib/roles";
import { clearSession, parseSession, readSessionRaw, subscribeSession } from "@/lib/session";
import { ProfileSheet } from "@/components/profile-sheet";

type MenuBox = { top: number; left: number; width: number };

export function SignOutButton({
  compact = false,
  tone = "dashboard",
}: {
  compact?: boolean;
  tone?: "dashboard" | "auth" | "kds";
}) {
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const [open, setOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [box, setBox] = useState<MenuBox | null>(null);
  const [leaving, setLeaving] = useState(false);
  const raw = useSyncExternalStore(subscribeSession, () => readSessionRaw() ?? "", () => "pending");
  const session = raw === "pending" ? null : parseSession(raw || null);
  const name = session?.user.name ?? "Conta";
  const role = session ? roleLabel(session.user.role) : "";
  const initial = name.trim().charAt(0).toUpperCase() || "C";

  const place = useCallback(() => {
    const node = buttonRef.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    const width = Math.max(rect.width, 196);
    const menuHeight = 104;
    const openUp = rect.bottom + menuHeight + 16 > window.innerHeight;
    const left = compact ? rect.left : Math.min(Math.max(8, rect.right - width), window.innerWidth - width - 8);
    setBox({
      top: openUp ? Math.max(8, rect.top - menuHeight - 8) : rect.bottom + 8,
      left: compact ? rect.left : left,
      width: compact ? rect.width : width,
    });
  }, [compact]);

  useEffect(() => {
    if (!open) return;
    place();
    function onPointer(event: MouseEvent) {
      const target = event.target as Node;
      if (rootRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, place]);

  function leave() {
    if (leaving) return;
    setLeaving(true);
    void clearSession().then(() => router.replace("/login"));
  }

  const auth = tone === "auth";
  const kds = tone === "kds";

  const menu =
    open && box && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            style={{ top: box.top, left: box.left, width: box.width }}
            className={
              auth
                ? "auth-user-menu"
                : kds
                  ? "fixed z-[80] rounded-2xl border border-white/15 bg-[#18352a] p-1.5 text-[#faf7f2] shadow-2xl"
                  : compact
                    ? "fixed z-[80] rounded-2xl border border-white/10 bg-[#162033] p-1.5 text-slate-100 shadow-xl"
                    : "dashboard-user-menu fixed z-[80] rounded-2xl border border-[rgba(31,61,50,0.14)] bg-white p-1.5 text-[#122b22] shadow-lg"
            }
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                setProfileOpen(true);
              }}
              className={
                auth
                  ? "auth-user-menu-item"
                  : kds
                    ? "flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-medium text-[#faf7f2] transition hover:bg-white/10"
                    : compact
                      ? "flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm text-slate-100 transition hover:bg-white/10"
                      : "flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-medium text-[#1f3d32] transition hover:bg-[#faf7f2]"
              }
            >
              <User className="size-4 opacity-80" />
              O meu perfil
            </button>
            <div
              role="separator"
              className={
                auth || kds || compact
                  ? "my-1 h-px bg-white/10"
                  : "my-1 h-px bg-[rgba(31,61,50,0.12)]"
              }
            />
            <button
              type="button"
              role="menuitem"
              onClick={leave}
              disabled={leaving}
              className={
                auth
                  ? "auth-user-menu-item"
                  : kds
                    ? "flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-medium text-rose-200 transition hover:bg-rose-500/20 disabled:opacity-60"
                    : compact
                      ? "flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm text-rose-100 transition hover:bg-rose-500/15 disabled:opacity-60"
                      : "flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm text-rose-800 transition hover:bg-rose-50 disabled:opacity-60"
              }
            >
              <LogOut className="size-4" />
              {leaving ? "A sair…" : "Sair"}
            </button>
          </div>,
          document.body,
        )
      : null;

  const triggerClass = auth
    ? "auth-user-trigger"
    : kds
      ? "flex max-w-56 items-center gap-2.5 rounded-2xl border border-white/15 bg-white/10 px-2.5 py-1.5 text-left text-[#faf7f2] backdrop-blur-sm transition hover:bg-white/15"
      : compact
        ? "flex w-full items-center gap-2 rounded-2xl px-2 py-2 text-left transition hover:bg-white/5"
        : "flex max-w-56 items-center gap-2 rounded-2xl border border-[var(--dash-card-border)] bg-white px-2 py-1.5 text-left shadow-sm transition hover:bg-[var(--cream)]";

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls={menuId}
        onClick={() => setOpen((value) => !value)}
        className={triggerClass}
      >
        <span
          className={
            auth
              ? "auth-user-avatar"
              : kds
                ? "grid size-8 shrink-0 place-items-center rounded-full bg-emerald-400/20 text-xs font-semibold text-emerald-200 ring-1 ring-emerald-300/25"
                : "grid size-8 shrink-0 place-items-center rounded-full bg-[rgba(31,61,50,0.08)] text-xs font-semibold text-[var(--forest)]"
          }
        >
          {initial}
        </span>
        <span className="min-w-0 flex-1">
          <span
            className={
              auth
                ? "auth-user-name"
                : kds
                  ? "block truncate text-sm font-medium text-[#faf7f2]"
                  : "block truncate text-sm text-[var(--ink)]"
            }
          >
            {name}
          </span>
          {role ? (
            <span
              className={
                auth
                  ? "auth-user-role"
                  : kds
                    ? "block truncate text-xs text-[#faf7f2]/70"
                    : "block truncate text-xs text-[var(--ink-soft)]"
              }
            >
              {role}
            </span>
          ) : null}
        </span>
        <ChevronDown
          className={
            auth
              ? `auth-user-chevron size-4 transition ${open ? "rotate-180" : ""}`
              : kds
                ? `size-4 shrink-0 text-[#faf7f2]/70 transition ${open ? "rotate-180" : ""}`
                : `size-4 shrink-0 text-[var(--ink-soft)] transition ${open ? "rotate-180" : ""}`
          }
        />
      </button>
      {menu}
      <ProfileSheet open={profileOpen} onOpenChange={setProfileOpen} />
    </div>
  );
}
