export const ROLES = ["SUPER_ADMIN", "ADMIN", "KITCHEN"] as const;

export type Role = (typeof ROLES)[number];

export function isRole(value: string): value is Role {
  return (ROLES as readonly string[]).includes(value);
}

export function homeFor(role: Role): "/super-admin" | "/admin" | "/kds" {
  if (role === "SUPER_ADMIN") return "/super-admin";
  if (role === "KITCHEN") return "/kds";
  return "/admin";
}

export function canAccess(pathname: string, role: Role): boolean {
  if (pathname.startsWith("/super-admin")) return role === "SUPER_ADMIN";
  if (pathname.startsWith("/admin")) return role === "ADMIN";
  if (pathname.startsWith("/kds")) return role === "ADMIN" || role === "KITCHEN";
  return true;
}

export function roleLabel(role: Role): string {
  const labels: Record<Role, string> = {
    SUPER_ADMIN: "Super Admin",
    ADMIN: "Gestor",
    KITCHEN: "Cozinha",
  };
  return labels[role];
}
