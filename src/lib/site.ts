function normalizeOrigin(value: string | undefined) {
  const trimmed = value?.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed.replace(/\/$/, "");
  return `https://${trimmed}`.replace(/\/$/, "");
}

export function siteUrl() {
  const configured =
    normalizeOrigin(process.env.NEXT_PUBLIC_SITE_URL) ||
    normalizeOrigin(process.env.SITE_URL) ||
    normalizeOrigin(process.env.URL) ||
    normalizeOrigin(process.env.DEPLOY_PRIME_URL) ||
    normalizeOrigin(process.env.VERCEL_PROJECT_PRODUCTION_URL) ||
    normalizeOrigin(process.env.VERCEL_URL);

  if (configured) return configured;

  if (process.env.NODE_ENV !== "production") {
    return "http://localhost:3000";
  }

  if (process.env.NETLIFY || process.env.VERCEL || process.env.CI) {
    throw new Error("NEXT_PUBLIC_SITE_URL é obrigatório em produção.");
  }

  return "http://localhost:3000";
}
