export function serverApiUrl() {
  const configured = (process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL)?.trim();
  if (configured) return configured.replace(/\/$/, "");
  if (process.env.NODE_ENV === "production") {
    throw new Error("API_URL não está configurada em produção.");
  }
  return "http://localhost:3333";
}
