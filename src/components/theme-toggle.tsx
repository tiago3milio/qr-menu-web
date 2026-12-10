"use client";

import { useSyncExternalStore } from "react";

const storageKey = "qr-menu-theme";
const themeEvent = "qr-theme";

function subscribe(onStoreChange: () => void) {
  window.addEventListener(themeEvent, onStoreChange);
  return () => window.removeEventListener(themeEvent, onStoreChange);
}

export function readTheme() {
  return window.localStorage.getItem(storageKey) === "light" ? "light" : "dark";
}

export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, readTheme, () => "dark" as const);

  function toggle() {
    window.localStorage.setItem(storageKey, theme === "light" ? "dark" : "light");
    window.dispatchEvent(new Event(themeEvent));
  }

  const toLight = theme !== "light";

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={toLight ? "Tema claro" : "Tema escuro"}
      className="grid size-9 place-items-center rounded-full border border-current/25"
    >
      {toLight ? (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4">
          <circle cx="12" cy="12" r="4" fill="currentColor" />
          <path
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.1 5.1l1.6 1.6M17.3 17.3l1.6 1.6M18.9 5.1l-1.6 1.6M6.7 17.3l-1.6 1.6"
          />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4">
          <path fill="currentColor" d="M15.2 2.6a9 9 0 1 0 6.2 14.6A8.2 8.2 0 0 1 15.2 2.6z" />
        </svg>
      )}
    </button>
  );
}
