"use client";

import { useRef } from "react";

let lastMessage = "";
let lastAt = 0;

export function toast(message: string) {
  if (!message || typeof document === "undefined") return;
  const now = Date.now();
  if (message === lastMessage && now - lastAt < 700) return;
  lastMessage = message;
  lastAt = now;
  let root = document.getElementById("qr-toasts");
  if (!root) {
    root = document.createElement("div");
    root.id = "qr-toasts";
    root.className = "pointer-events-none fixed inset-x-0 bottom-4 z-[80] flex flex-col items-center gap-2 px-4";
    document.body.appendChild(root);
  }
  const item = document.createElement("p");
  item.role = "status";
  item.className = "pointer-events-auto max-w-md rounded-2xl border border-rose-400/30 bg-[#2a1218] px-4 py-3 text-sm text-rose-50 shadow-lg";
  item.textContent = message;
  root.appendChild(item);
  window.setTimeout(() => item.remove(), 4500);
}

export function useErrorToast(message: string | null) {
  const shown = useRef<string | null>(null);
  if (!message) {
    shown.current = null;
    return;
  }
  if (message === shown.current) return;
  shown.current = message;
  toast(message);
}

export function ToastViewport() {
  return <div id="qr-toasts" className="pointer-events-none fixed inset-x-0 bottom-4 z-[80] flex flex-col items-center gap-2 px-4" />;
}
