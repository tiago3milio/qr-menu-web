"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { readTheme, ThemeToggle } from "@/components/theme-toggle";

const themeEvent = "qr-theme";

function subscribe(onStoreChange: () => void) {
  window.addEventListener(themeEvent, onStoreChange);
  return () => window.removeEventListener(themeEvent, onStoreChange);
}

function subscribeScroll(onStoreChange: () => void) {
  window.addEventListener("scroll", onStoreChange, { passive: true });
  document.addEventListener("scroll", onStoreChange, { passive: true, capture: true });
  return () => {
    window.removeEventListener("scroll", onStoreChange);
    document.removeEventListener("scroll", onStoreChange, true);
  };
}

function scrolledDown() {
  const top = Math.max(window.scrollY, document.documentElement.scrollTop, document.body.scrollTop);
  return top > 480;
}

function scrollToTop() {
  const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
  window.scrollTo({ top: 0, behavior });
}

export function MarketingShell({ children }: { children: React.ReactNode }) {
  const theme = useSyncExternalStore(subscribe, readTheme, () => "dark" as const);
  const showTop = useSyncExternalStore(subscribeScroll, scrolledDown, () => false);

  return (
    <div className="marketing" data-theme={theme}>
      <header className="sticky top-0 z-10 flex items-center justify-between bg-inherit/80 px-6 py-4 backdrop-blur-md sm:px-10">
        <Link href="/" className="display whitespace-nowrap text-xl">
          QR Menu
        </Link>
        <nav className="flex items-center gap-3 text-sm sm:gap-5">
          <ThemeToggle />
          <Link href="/login">Entrar</Link>
          <Link href="/registar" className="cta hidden items-center sm:inline-flex">
            Criar restaurante
          </Link>
        </nav>
      </header>
      {children}
      {showTop ? (
        <button
          type="button"
          aria-label="Voltar ao topo"
          onClick={scrollToTop}
          className="fixed right-5 bottom-5 z-20 grid size-11 place-items-center rounded-full border border-current/20 bg-[#10241c] text-[#f4f7f2]"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4">
            <path fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" d="M6 14l6-6 6 6" />
          </svg>
        </button>
      ) : null}
    </div>
  );
}
