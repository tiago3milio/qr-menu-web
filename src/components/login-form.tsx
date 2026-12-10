"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import { canAccess, homeFor, isRole, type Role } from "@/lib/roles";
import { writeSession } from "@/lib/session";
import { Button, Field, controlClass } from "@/components/form-kit";
import { useErrorToast } from "@/lib/toast";

type LoginResponse = {
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
    restaurantId: string | null;
  };
};

export function LoginForm() {
  const router = useRouter();
  const search = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  useErrorToast(error);
  const [sending, setSending] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSending(true);
    setError(null);
    try {
      const result = await api<LoginResponse>("/api/auth/login", {
        token: null,
        body: { email, password },
      });
      if (!isRole(result.user.role)) {
        setError("O papel desta conta não abre nenhum painel.");
        return;
      }
      const role: Role = result.user.role;
      writeSession({ ...result.user, role });
      const next = search.get("next");
      const target = next && next.startsWith("/") && !next.startsWith("//") && canAccess(next, role) ? next : homeFor(role);
      router.replace(target);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Não foi possível entrar.");
    } finally {
      setSending(false);
    }
  }

  return (
    <form onSubmit={(event) => void onSubmit(event)} className="w-full max-w-sm space-y-4 rounded-3xl border border-white/10 bg-[#101826] p-6">
      <div>
        <p className="text-xs uppercase tracking-[0.16em] text-emerald-400">QR Menu</p>
        <h1 className="mt-2 text-2xl font-semibold">Entrar</h1>
      </div>
      <Field label="Email">
        <input className={controlClass} type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required />
      </Field>
      <Field label="Palavra-passe">
        <input className={controlClass} type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
      </Field>
      {error ? (
        <p role="alert" className="text-sm text-red-300">
          {error}
        </p>
      ) : null}
      <Button type="submit" className="w-full" disabled={sending}>
        {sending ? "A entrar…" : "Entrar"}
      </Button>
      <Link href="/login/repor" className="block text-center text-sm text-slate-400 hover:text-white">
        Esqueci a palavra-passe
      </Link>
      <Link href="/login/repor" className="block text-center text-sm text-emerald-300 hover:text-emerald-200">
        Recebi um convite
      </Link>
      <Link href="/registar" className="block text-center text-sm text-emerald-300 hover:text-emerald-200">
        Criar conta
      </Link>
    </form>
  );
}
