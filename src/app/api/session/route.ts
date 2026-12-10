import { NextRequest, NextResponse } from "next/server";
import { isRole } from "@/lib/roles";
import { ADMIN_COOKIE, SESSION_COOKIE, sessionCookieOptions } from "@/lib/session-cookie";

function payload(token: string) {
  const part = token.split(".")[1];
  if (!part) return null;
  try {
    const padded = part.replaceAll("-", "+").replaceAll("_", "/") + "=".repeat((4 - (part.length % 4)) % 4);
    const data = JSON.parse(Buffer.from(padded, "base64").toString("utf8")) as {
      sub?: unknown;
      role?: unknown;
      restaurantId?: unknown;
      impersonatedBy?: unknown;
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
      impersonatedBy: typeof data.impersonatedBy === "string" ? data.impersonatedBy : null,
    };
  } catch {
    return null;
  }
}

function clearCookies(response: NextResponse) {
  response.cookies.set(SESSION_COOKIE, "", { ...sessionCookieOptions(), maxAge: 0 });
  response.cookies.set(ADMIN_COOKIE, "", { ...sessionCookieOptions(), maxAge: 0 });
}

export async function GET(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const user = token ? payload(decodeURIComponent(token)) : null;
  if (!user) return NextResponse.json({ error: "Sem sessão." }, { status: 401 });
  return NextResponse.json(user);
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  clearCookies(response);
  return response;
}
