"use client";

import { useEffect, useRef } from "react";
import { notifyError } from "@/lib/notify";

let lastMessage = "";
let lastAt = 0;

export function toast(message: string) {
  if (!message || typeof window === "undefined") return;
  const now = Date.now();
  if (message === lastMessage && now - lastAt < 700) return;
  lastMessage = message;
  lastAt = now;
  notifyError(message);
}

export function useErrorToast(message: string | null) {
  const shown = useRef<string | null>(null);
  useEffect(() => {
    if (!message) {
      shown.current = null;
      return;
    }
    if (message === shown.current) return;
    shown.current = message;
    toast(message);
  }, [message]);
}

export function ToastViewport() {
  return null;
}
