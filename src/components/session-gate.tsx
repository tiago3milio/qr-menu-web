"use client";

import { useSyncExternalStore, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { canAccess, homeFor, isRole } from "@/lib/roles";
import { parseSession, readSessionRaw, subscribeSession, writeSession, type SessionUser } from "@/lib/session";

function Redirect({ href }: { href: string }) {
  const router = useRouter();
  useEffect(() => {
    router.replace(href);
  }, [href, router]);
  return <div className="grid min-h-screen place-items-center text-sm text-slate-400">A redirecionar…</div>;
}

export function SessionGate({ children }: { children: React.ReactNode }) {
  const raw = useSyncExternalStore(subscribeSession, () => readSessionRaw() ?? "", () => "pending");
  const pathname = usePathname();
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    if (parseSession(readSessionRaw())) return;
    let cancelled = false;
    void fetch("/api/session")
      .then(async (response) => {
        if (!response.ok) return null;
        return (await response.json()) as SessionUser;
      })
      .then((user) => {
        if (cancelled) return;
        if (user && isRole(user.role)) writeSession(user);
        setChecked(true);
      })
      .catch(() => {
        if (!cancelled) setChecked(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (raw === "pending") return children;

  const session = parseSession(raw || null);
  if (!session && !checked) {
    return <div className="grid min-h-screen place-items-center text-sm text-slate-400">A abrir…</div>;
  }

  if (!session) {
    return <Redirect href={`/login?next=${encodeURIComponent(pathname)}`} />;
  }
  if (!canAccess(pathname, session.user.role)) {
    return <Redirect href={homeFor(session.user.role)} />;
  }
  return children;
}
