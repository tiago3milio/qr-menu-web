import { NextResponse, type NextRequest } from "next/server";
import { canAccess, homeFor, isRole, type Role } from "@/lib/roles";

function roleFromToken(token: string): Role | null {
  const part = token.split(".")[1];
  if (!part) return null;
  try {
    const padded = part.replaceAll("-", "+").replaceAll("_", "/") + "=".repeat((4 - (part.length % 4)) % 4);
    const payload = JSON.parse(atob(padded)) as { role?: unknown; exp?: unknown };
    if (typeof payload.exp === "number" && payload.exp * 1000 < Date.now()) return null;
    return typeof payload.role === "string" && isRole(payload.role) ? payload.role : null;
  } catch {
    return null;
  }
}

function safeNext(value: string | null): string | null {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return null;
  return value;
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const raw = request.cookies.get("qr_token")?.value;
  const role = raw ? roleFromToken(decodeURIComponent(raw)) : null;
  const needsSession =
    pathname.startsWith("/super-admin") || pathname.startsWith("/admin") || pathname.startsWith("/kds");

  if (!role) {
    if (!needsSession) return NextResponse.next();
    const login = new URL("/login", request.url);
    login.searchParams.set("next", pathname);
    return NextResponse.redirect(login);
  }

  if (pathname.startsWith("/login")) {
    const next = safeNext(request.nextUrl.searchParams.get("next"));
    const target = next && canAccess(next, role) ? next : homeFor(role);
    return NextResponse.redirect(new URL(target, request.url));
  }

  if (needsSession && !canAccess(pathname, role)) {
    return NextResponse.redirect(new URL(homeFor(role), request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/super-admin", "/super-admin/:path*", "/admin", "/admin/:path*", "/kds", "/kds/:path*", "/login"],
};
