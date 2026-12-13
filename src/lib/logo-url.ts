import { API_URL } from "@/lib/api";

/** Normaliza URLs absolutas ou relativas do logótipo vindas da API. */
export function resolveLogoUrl(url: string | null | undefined): string | null {
  const trimmed = url?.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("//")) return `https:${trimmed}`;
  if (trimmed.startsWith("/")) {
    const base = API_URL.replace(/\/$/, "");
    return base ? `${base}${trimmed}` : trimmed;
  }
  return trimmed;
}