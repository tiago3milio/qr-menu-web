import { isRole, type Role } from "@/lib/roles";

const STORAGE_KEY = "qr-menu-session";
const CHANGE = "qr-session-change";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  restaurantId: string | null;
  impersonatedBy?: string | null;
};

export type Session = {
  user: SessionUser;
};

export function parseSession(raw: string | null): Session | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { user?: SessionUser };
    if (!parsed?.user || !isRole(parsed.user.role)) return null;
    return {
      user: {
        ...parsed.user,
        role: parsed.user.role,
        impersonatedBy: typeof parsed.user.impersonatedBy === "string" ? parsed.user.impersonatedBy : null,
      },
    };
  } catch {
    return null;
  }
}

export function readSessionRaw(): string | null {
  return window.localStorage.getItem(STORAGE_KEY);
}

export function subscribeSession(onStoreChange: () => void) {
  window.addEventListener(CHANGE, onStoreChange);
  window.addEventListener("storage", onStoreChange);
  return () => {
    window.removeEventListener(CHANGE, onStoreChange);
    window.removeEventListener("storage", onStoreChange);
  };
}

export function readSession(): Session | null {
  if (typeof window === "undefined") return null;
  return parseSession(readSessionRaw());
}

function publish() {
  window.dispatchEvent(new Event(CHANGE));
}

export function writeSession(user: SessionUser) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ user }));
  publish();
}

export async function clearSession() {
  window.localStorage.removeItem(STORAGE_KEY);
  window.sessionStorage.removeItem("qr-admin-profile");
  publish();
  await fetch("/api/session", { method: "DELETE" }).catch(() => undefined);
}
