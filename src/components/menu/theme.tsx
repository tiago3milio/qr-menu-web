"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

export type ThemeChoice = "light" | "dark";
const THEME_KEY = "qr-menu-theme";

function readThemeChoice(): ThemeChoice {
  const value = window.localStorage.getItem(THEME_KEY);
  if (value === "light" || value === "dark") return value;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function subscribeTheme(onStoreChange: () => void) {
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const onStorage = (event: StorageEvent) => {
    if (event.key === THEME_KEY) onStoreChange();
  };
  media.addEventListener("change", onStoreChange);
  window.addEventListener("storage", onStorage);
  window.addEventListener("qr-menu-theme", onStoreChange);
  return () => {
    media.removeEventListener("change", onStoreChange);
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("qr-menu-theme", onStoreChange);
  };
}

function setThemeChoice(choice: ThemeChoice) {
  window.localStorage.setItem(THEME_KEY, choice);
  window.dispatchEvent(new Event("qr-menu-theme"));
}

export function useMenuTheme() {
  const [choice, setChoice] = useState<ThemeChoice>("light");
  useEffect(() => {
    setChoice(readThemeChoice());
    return subscribeTheme(() => setChoice(readThemeChoice()));
  }, []);
  return { choice, dark: choice === "dark", setChoice: setThemeChoice };
}

export function ThemeSwitch({ choice, onChange }: { choice: ThemeChoice; onChange: (choice: ThemeChoice) => void }) {
  const options = [
    { id: "light" as const, label: "Claro", icon: Sun },
    { id: "dark" as const, label: "Escuro", icon: Moon },
  ];
  return (
    <div className="flex rounded-full border border-gray-200 bg-gray-100 p-1 dark:border-white/10 dark:bg-white/10" role="group" aria-label="Tema">
      {options.map(({ id, label, icon: Icon }) => {
        const selected = choice === id;
        return (
          <button
            key={id}
            type="button"
            aria-label={label}
            aria-pressed={selected}
            onClick={() => onChange(id)}
            className={`grid size-8 place-items-center rounded-full transition ${selected ? "bg-white text-black shadow-sm dark:bg-[#0c121c] dark:text-white" : "text-gray-400"}`}
          >
            <Icon className="size-4" />
          </button>
        );
      })}
    </div>
  );
}
