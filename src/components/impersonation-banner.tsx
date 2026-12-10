"use client";

import { useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { stopImpersonation } from "@/lib/impersonate";
import { roleLabel } from "@/lib/roles";
import { parseSession, readSessionRaw, subscribeSession } from "@/lib/session";

export function ImpersonationBanner() {
  const router = useRouter();
  const raw = useSyncExternalStore(subscribeSession, () => readSessionRaw() ?? "", () => "");
  const session = parseSession(raw || null);
  if (!session?.user.impersonatedBy) return null;

  return (
    <div className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 bg-amber-500 px-4 py-2 text-sm font-medium text-slate-950">
      <p>
        Sessão de apoio · a ver a conta de {session.user.name} ({roleLabel(session.user.role)}). Expira em 15 minutos.
      </p>
      <button
        type="button"
        className="rounded-full bg-slate-950 px-3 py-1 text-xs text-amber-100"
        onClick={() => {
          void stopImpersonation()
            .then(() => router.replace("/super-admin"))
            .catch(() => router.replace("/login"));
        }}
      >
        Voltar ao super-admin
      </button>
    </div>
  );
}
