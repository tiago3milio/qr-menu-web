import type { NextConfig } from "next";

const resolvedApiUrl = (process.env.NEXT_PUBLIC_API_URL || process.env.API_URL || "").trim();
const resolvedSiteUrl = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  process.env.SITE_URL ||
  process.env.URL ||
  process.env.DEPLOY_PRIME_URL ||
  ""
).trim();

const nextConfig: NextConfig = {
  env: {
    ...(resolvedApiUrl ? { NEXT_PUBLIC_API_URL: resolvedApiUrl } : {}),
    ...(resolvedSiteUrl ? { NEXT_PUBLIC_SITE_URL: resolvedSiteUrl } : {}),
  },
  // O telemóvel abre o dev server pelo IP da rede, não por localhost.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*"],
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
  experimental: {
    agentFeedback: true,
    agentUpgrade: "security",
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
