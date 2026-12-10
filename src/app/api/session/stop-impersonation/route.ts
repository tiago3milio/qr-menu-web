import { NextRequest, NextResponse } from "next/server";
import { isRole } from "@/lib/roles";
import { ADMIN_COOKIE, SESSION_COOKIE, sessionCookieOptions } from "@/lib/session-cookie";
import { serverApiUrl } from "@/lib/server-api";

function payload(token: string) {
  const part = token.split(".")[1];
  if (!part) return null;
  try {
    const padded = part.replaceAll("-", "+").replaceAll("_", "/") + "=".repeat((4 - (part.length % 4)) % 4);
    const data = JSON.parse(Buffer.from(padded, "base64").toString("utf8")) as {
      sub?: unknown;
      role?: unknown;
      restaurantId?: unknown;
      exp?: unknown;
    };
    if (typeof data.exp === "number" && data.exp * 1000 < Date.now()) return null;
    if (typeof data.sub !== "string" || typeof data.role !== "string" || !isRole(data.role)) return null;
    return {
      id: data.sub,
      name: "Conta",
      email: "",
      role: data.role,
      restaurantId: typeof data.restaurantId === "string" ? data.restaurantId : null,
      impersonatedBy: null,
    };
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  const admin = request.cookies.get(ADMIN_COOKIE)?.value;
  if (!admin) {
    return NextResponse.json({ error: "Não há sessão de super-admin para restaurar." }, { status: 409 });
  }
  const token = (() => {
    try {
      return decodeURIComponent(admin);
    } catch {
      return admin;
    }
  })();
  const user = payload(token);
  if (!user || user.role !== "SUPER_ADMIN") {
    const response = NextResponse.json({ error: "A sessão de super-admin expirou." }, { status: 401 });
    response.cookies.set(ADMIN_COOKIE, "", { ...sessionCookieOptions(), maxAge: 0 });
    return response;
  }

  const current = request.cookies.get(SESSION_COOKIE)?.value;
  let targetUserId: string | undefined;
  if (current) {
    try {
      const active = payload(decodeURIComponent(current));
      if (active && active.id !== user.id) targetUserId = active.id;
    } catch {
      targetUserId = undefined;
    }
  }
  await fetch(`${serverApiUrl()}/api/platform/impersonation/end`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(targetUserId ? { targetUserId } : {}),
    cache: "no-store",
  }).catch(() => undefined);

  const response = NextResponse.json(user);
  response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
  response.cookies.set(ADMIN_COOKIE, "", { ...sessionCookieOptions(), maxAge: 0 });
  return response;
}
