import { clearSession, parseSession, readSessionRaw, writeSession, type SessionUser } from "@/lib/session";
import { isRole } from "@/lib/roles";

const configuredApiUrl = process.env.NEXT_PUBLIC_API_URL?.trim();
export const API_URL = (
  configuredApiUrl || (process.env.NODE_ENV !== "production" ? "http://localhost:3333" : "")
).replace(/\/$/, "");

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

type RequestOptions = {
  method?: string;
  body?: unknown;
  token?: string | null;
};

export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers = new Headers();
  if (options.token === null) headers.set("x-qr-anonymous", "1");
  if (options.body !== undefined) headers.set("Content-Type", "application/json");
  const suffix = path.startsWith("/api/") ? path.slice(4) : path;

  const response = await fetch(`/api/backend${suffix}`, {
    method: options.method ?? (options.body === undefined ? "GET" : "POST"),
    headers,
    credentials: "same-origin",
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });

  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: "A API devolveu uma resposta inválida." };
    }
  }

  if (!response.ok) {
    if (response.status === 401 && options.token !== null) {
      const current = parseSession(readSessionRaw());
      if (current?.user.impersonatedBy) {
        const restored = await fetch("/api/session/stop-impersonation", { method: "POST" });
        if (restored.ok) {
          const saved = window.sessionStorage.getItem("qr-admin-profile");
          const admin = saved ? parseSession(saved) : null;
          window.sessionStorage.removeItem("qr-admin-profile");
          if (admin) writeSession(admin.user);
          else {
            const body = (await restored.json()) as SessionUser;
            if (isRole(body.role)) writeSession(body);
          }
          throw new ApiError("A sessão de apoio terminou. Voltaste à conta de super-admin.", 401);
        }
      }
      void clearSession();
    }
    const message =
      data && typeof data === "object" && "error" in data && typeof data.error === "string"
        ? data.error
        : "Pedido rejeitado.";
    throw new ApiError(message, response.status);
  }

  return data as T;
}

export async function uploadImage(file: File, kind: "logo" | "dish"): Promise<string> {
  const body = new FormData();
  body.set("file", file);
  const response = await fetch(`/api/backend/uploads?kind=${kind}`, {
    method: "POST",
    body,
    credentials: "same-origin",
  });
  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: "A API devolveu uma resposta inválida." };
    }
  }
  if (!response.ok) {
    if (response.status === 401) void clearSession();
    const message =
      data && typeof data === "object" && "error" in data && typeof data.error === "string"
        ? data.error
        : "Não foi possível enviar a imagem.";
    throw new ApiError(message, response.status);
  }
  if (!data || typeof data !== "object" || !("url" in data) || typeof data.url !== "string") {
    throw new ApiError("A API devolveu uma resposta inválida.", response.status);
  }
  return data.url;
}

function isPrivateLanHost(host: string) {
  return (
    /^192\.168\.\d{1,3}\.\d{1,3}$/.test(host) ||
    /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/.test(host)
  );
}

function isLocalHostname(host: string) {
  return host === "localhost" || host === "127.0.0.1" || host === "[::1]";
}

function socketBase(): URL | null {
  if (!API_URL) return null;
  let url: URL;
  try {
    url = new URL(API_URL);
  } catch {
    return null;
  }
  if (typeof window !== "undefined") {
    const pageHost = window.location.hostname;
    if (isPrivateLanHost(pageHost)) {
      url.hostname = pageHost;
      url.protocol = window.location.protocol;
    } else if (!isLocalHostname(pageHost) && isLocalHostname(url.hostname)) {
      return null;
    }
  }
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  url.search = "";
  return url;
}

export function kitchenSocketUrl(restaurantId: string): string | null {
  const url = socketBase();
  if (!url) return null;
  url.pathname = `/api/ws/kitchen/${restaurantId}`;
  return url.toString();
}

export function publicSocketUrl(restaurantId: string, qrToken?: string | null): string | null {
  const url = socketBase();
  if (!url) return null;
  url.pathname = `/api/ws/public/${restaurantId}`;
  if (qrToken) url.searchParams.set("mesa", qrToken);
  return url.toString();
}
