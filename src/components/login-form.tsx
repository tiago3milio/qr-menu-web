"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import { canAccess, homeFor, isRole, type Role } from "@/lib/roles";
import { writeSession } from "@/lib/session";
import { AuthCard } from "@/components/auth-card";
import { PasswordField } from "@/components/auth-fields";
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
    <AuthCard title="Entrar">
      <form onSubmit={(event) => void onSubmit(event)} className="grid gap-4">
        <label className="auth-field">
          Email
          <input
            className="auth-input"
            type="email"
            autoComplete="username"
            placeholder="nome@restaurante.pt"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </label>
        <PasswordField
          label="Palavra-passe"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
          aside={<Link href="/login/repor">Esqueci a palavra-passe</Link>}
        />
        {error ? (
          <p role="alert" className="auth-alert">
            {error}
          </p>
        ) : null}
        <button type="submit" className="auth-submit" disabled={sending} aria-busy={sending}>
          {sending ? "A entrar…" : "Entrar"}
        </button>
        <div className="auth-foot">
          <p>
            Ainda não tens conta? <Link href="/registar">Criar restaurante</Link>
          </p>
          <p>
            <Link href="/login/repor">Recebi um convite de equipa</Link>
          </p>
        </div>
      </form>
    </AuthCard>
  );
}
