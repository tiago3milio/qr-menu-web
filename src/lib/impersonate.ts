import { api } from "@/lib/api";
import { isRole } from "@/lib/roles";
import { parseSession, readSessionRaw, writeSession, type SessionUser } from "@/lib/session";

const ADMIN_PROFILE = "qr-admin-profile";

export async function startImpersonation(userId: string) {
  const current = readSessionRaw();
  if (current) window.sessionStorage.setItem(ADMIN_PROFILE, current);
  const result = await api<{ user: SessionUser }>("/api/platform/impersonate", { body: { userId } });
  if (!isRole(result.user.role)) {
    throw new Error("O papel desta conta não abre nenhum painel.");
  }
  writeSession({ ...result.user, role: result.user.role });
  return result.user;
}

export async function stopImpersonation() {
  const saved = window.sessionStorage.getItem(ADMIN_PROFILE);
  const response = await fetch("/api/session/stop-impersonation", { method: "POST" });
  const body = (await response.json()) as SessionUser & { error?: string };
  if (!response.ok) {
    throw new Error(body.error ?? "Não foi possível voltar à conta de super-admin.");
  }
  const admin = saved ? parseSession(saved) : null;
  window.sessionStorage.removeItem(ADMIN_PROFILE);
  if (admin) {
    writeSession(admin.user);
    return admin.user;
  }
  if (!isRole(body.role)) throw new Error("A sessão de super-admin expirou.");
  writeSession(body);
  return body;
}
