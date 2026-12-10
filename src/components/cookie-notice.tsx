"use client";

import { useSyncExternalStore } from "react";

const storageKey = "qr-cookie-notice";
const changeEvent = "qr-cookie-notice";

function readAccepted() {
  return window.localStorage.getItem(storageKey) === "1";
}

function subscribe(onStoreChange: () => void) {
  window.addEventListener(changeEvent, onStoreChange);
  window.addEventListener("storage", onStoreChange);
  return () => {
    window.removeEventListener(changeEvent, onStoreChange);
    window.removeEventListener("storage", onStoreChange);
  };
}

export function CookieNotice() {
  const accepted = useSyncExternalStore(subscribe, readAccepted, () => true);
  if (accepted) return null;

  return (
    <div className="fixed inset-x-3 bottom-20 z-30 border border-current/20 bg-[#10241c] p-4 text-sm text-[#f4f7f2] shadow-lg sm:inset-x-auto sm:right-5 sm:bottom-5 sm:max-w-sm">
      <p>Este site não usa cookies de publicidade. A sessão só fica guardada depois de entrares.</p>
      <button
        type="button"
        className="cta mt-3 inline-flex items-center"
        onClick={() => {
          window.localStorage.setItem(storageKey, "1");
          window.dispatchEvent(new Event(changeEvent));
        }}
      >
        Percebi
      </button>
    </div>
  );
}
