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
import { AuthCard } from "@/components/auth-card";
import { PasswordField, PasswordRules } from "@/components/auth-fields";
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
    <AuthCard title="Criar conta" lead="Crias a conta. A seguir dás o nome ao estabelecimento." wide>
      <form onSubmit={(event) => void onSubmit(event)} className="grid gap-4">
        {plan ? (
          <div className="auth-plan">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-sm">{plan.name}</p>
              <p className="text-sm">
                {money(plan.monthlyAmount)}
                <span className="auth-note"> / mês</span>
              </p>
            </div>
            <p className="auth-note mt-1">{plan.description}</p>
          </div>
        ) : null}
        <label className="auth-field">
          Nome
          <input className="auth-input" autoComplete="name" placeholder="O teu nome" value={name} onChange={(event) => setName(event.target.value)} required minLength={2} />
        </label>
        <label className="auth-field">
          Email
          <input
            className="auth-input"
            type="email"
            autoComplete="email"
            placeholder="nome@restaurante.pt"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </label>
        <div className="grid gap-2">
          <PasswordField
            label="Palavra-passe"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
            minLength={10}
          />
          <PasswordRules password={password} />
        </div>
        {error ? (
          <p role="alert" className="auth-alert">
            {error}
          </p>
        ) : null}
        <button type="submit" className="auth-submit" disabled={sending} aria-busy={sending}>
          {sending ? "A criar…" : "Criar conta"}
        </button>
        <div className="auth-foot">
          <p>
            Já tens conta? <Link href="/login">Entrar</Link>
          </p>
        </div>
      </form>
    </AuthCard>
  );
}
