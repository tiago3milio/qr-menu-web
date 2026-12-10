export const SESSION_COOKIE = "qr_token";
export const ADMIN_COOKIE = "qr_admin_token";

export function sessionCookieOptions(maxAge = 60 * 60 * 24 * 7) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  };
}
