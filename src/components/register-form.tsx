"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import { money } from "@/lib/format";
import { isRole, type Role } from "@/lib/roles";
import { writeSession } from "@/lib/session";
import { Button, Field, controlClass } from "@/components/form-kit";
import { useErrorToast } from "@/lib/toast";

type Plan = { code: string; name: string; description: string; monthlyAmount: string };

export function RegisterForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  useErrorToast(error);
  const [sending, setSending] = useState(false);
  const plansQuery = useQuery({
    queryKey: queryKeys.plans,
    queryFn: () => api<{ plans: Plan[] }>("/api/billing/plans", { token: null }),
    retry: false,
  });
  const plans = plansQuery.data?.plans ?? [];

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (password.length < 10 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      setError("A palavra-passe precisa de 10 caracteres, com uma letra e um número.");
      return;
    }
    setSending(true);
    setError(null);
    try {
      await api("/api/auth/register", {
        token: null,
        body: { name: name.trim(), email: email.trim(), password },
      });
      const result = await api<{
        user: { id: string; name: string; email: string; role: string; restaurantId: string | null };
      }>("/api/auth/login", {
        token: null,
        body: { email: email.trim(), password },
      });
      if (!isRole(result.user.role)) {
        setError("A conta foi criada, mas o papel não abre o painel.");
        return;
      }
      writeSession({ ...result.user, role: result.user.role as Role });
      router.replace("/admin");
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Não foi possível criar a conta.");
    } finally {
      setSending(false);
    }
  }

  const plan = plans[0];

  return (
    <form onSubmit={(event) => void onSubmit(event)} className="w-full max-w-md space-y-4 rounded-3xl border border-white/10 bg-[#101826] p-6">
      <div>
        <p className="text-xs uppercase tracking-[0.16em] text-emerald-400">QR Menu</p>
        <h1 className="mt-2 text-2xl font-semibold">Criar conta</h1>
        <p className="mt-2 text-sm text-slate-400">Crias a conta. A seguir dás o nome ao estabelecimento.</p>
      </div>
      {plan ? (
        <div className="rounded-2xl border border-white/10 bg-[#0c1422] px-4 py-3">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-sm text-emerald-300">{plan.name}</p>
            <p className="text-sm font-semibold">
              {money(plan.monthlyAmount)}
              <span className="font-normal text-slate-400"> / mês</span>
            </p>
          </div>
          <p className="mt-1 text-xs text-slate-400">{plan.description}</p>
        </div>
      ) : null}
      <Field label="Nome">
        <input className={controlClass} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} required minLength={2} />
      </Field>
      <Field label="Email">
        <input className={controlClass} type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
      </Field>
      <Field label="Palavra-passe">
        <input className={controlClass} type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={10} />
        <span className="mt-1.5 block text-xs text-slate-500">Pelo menos 10 caracteres, com uma letra e um número.</span>
      </Field>
      {error ? (
        <p role="alert" className="text-sm text-red-300">
          {error}
        </p>
      ) : null}
      <Button type="submit" className="w-full" disabled={sending}>
        {sending ? "A criar…" : "Criar conta"}
      </Button>
      <Link href="/login" className="block text-center text-sm text-slate-400 hover:text-white">
        Já tenho conta
      </Link>
    </form>
  );
}
