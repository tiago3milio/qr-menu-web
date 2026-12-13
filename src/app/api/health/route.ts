import { NextResponse } from "next/server";
import { serverApiUrl } from "@/lib/server-api";

export async function GET() {
  try {
    const response = await fetch(new URL("/health", serverApiUrl()), { cache: "no-store" });
    if (!response.ok) return NextResponse.json({ status: "unavailable" }, { status: 503 });
    return NextResponse.json({ status: "ok" });
  } catch {
    return NextResponse.json({ status: "unavailable" }, { status: 503 });
  }
}
