import { NextRequest, NextResponse } from "next/server";
import { ADMIN_COOKIE, SESSION_COOKIE, sessionCookieOptions } from "@/lib/session-cookie";
import { serverApiUrl } from "@/lib/server-api";

function cookieValue(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

async function forward(request: NextRequest, path: string[]) {
  const target = new URL(`/api/${path.join("/")}`, serverApiUrl());
  target.search = request.nextUrl.search;
  const headers = new Headers();
  const contentType = request.headers.get("content-type");
  if (contentType) headers.set("content-type", contentType);
  if (request.headers.get("x-qr-anonymous") !== "1") {
    const token = request.cookies.get(SESSION_COOKIE)?.value;
    if (token) headers.set("authorization", `Bearer ${cookieValue(token)}`);
  }

  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  const multipart = contentType?.includes("multipart/form-data") ?? false;
  const response = await fetch(target, {
    method: request.method,
    headers,
    body: hasBody ? (multipart ? await request.arrayBuffer() : await request.text()) : undefined,
    cache: "no-store",
  });

  if (response.status === 204 || response.status === 205) {
    return new NextResponse(null, { status: response.status });
  }

  const text = await response.text();
  const responseType = response.headers.get("content-type") ?? "";
  if (responseType.includes("application/json") && text) {
    try {
      const data = JSON.parse(text) as { token?: unknown; impersonation?: { expiresIn?: unknown } };
      if (typeof data.token === "string" && data.token) {
        const { token: issued, ...rest } = data;
        const outgoing = NextResponse.json(rest, { status: response.status });
        const impersonation = path.join("/") === "platform/impersonate";
        if (impersonation) {
          const current = request.cookies.get(SESSION_COOKIE)?.value;
          const saved = request.cookies.get(ADMIN_COOKIE)?.value;
          if (current && !saved) {
            outgoing.cookies.set(ADMIN_COOKIE, cookieValue(current), sessionCookieOptions());
          }
          const requested = data.impersonation?.expiresIn;
          const maxAge = typeof requested === "number" && requested >= 60 && requested <= 3600 ? requested : 900;
          outgoing.cookies.set(SESSION_COOKIE, issued, sessionCookieOptions(maxAge));
        } else {
          outgoing.cookies.set(SESSION_COOKIE, issued, sessionCookieOptions());
        }
        return outgoing;
      }
    } catch {
      // A resposta segue como texto.
    }
  }

  return new NextResponse(text, {
    status: response.status,
    headers: responseType ? { "content-type": responseType } : undefined,
  });
}

type Context = { params: Promise<{ path: string[] }> };

export async function GET(request: NextRequest, context: Context) {
  const { path } = await context.params;
  return forward(request, path);
}

export async function POST(request: NextRequest, context: Context) {
  const { path } = await context.params;
  return forward(request, path);
}

export async function PATCH(request: NextRequest, context: Context) {
  const { path } = await context.params;
  return forward(request, path);
}

export async function PUT(request: NextRequest, context: Context) {
  const { path } = await context.params;
  return forward(request, path);
}

export async function DELETE(request: NextRequest, context: Context) {
  const { path } = await context.params;
  return forward(request, path);
}
