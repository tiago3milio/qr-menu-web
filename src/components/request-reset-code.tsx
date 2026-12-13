"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { api, ApiError } from "@/lib/api";
import { useResendWait } from "@/components/use-resend-wait";
import { useErrorToast } from "@/lib/toast";

export function RequestResetCode({ onSent }: { onSent: (email: string, notice: string, justSent?: boolean) => void }) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  useErrorToast(error);
  const [busy, setBusy] = useState(false);
  const { wait, start } = useResendWait();

  async function requestCode(event: FormEvent) {
    event.preventDefault();
    if (wait > 0) return;
    setBusy(true);
    setError(null);
    try {
      const result = await api<{ message: string }>("/api/auth/forgot-password", {
        token: null,
        body: { email },
      });
      start();
      onSent(email, result.message, true);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Não foi possível enviar o código.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(event) => void requestCode(event)} className="space-y-4">
      <label className="auth-field">
        Email da conta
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
      {error ? (
        <p role="alert" className="auth-alert">
          {error}
        </p>
      ) : null}
      <button type="submit" className="auth-submit" disabled={busy || wait > 0} aria-busy={busy}>
        {busy ? "A enviar…" : wait > 0 ? `Podes reenviar em ${wait}s` : "Enviar código"}
      </button>
      <div className="auth-foot">
        <button type="button" className="auth-link" disabled={!email.includes("@")} onClick={() => onSent(email.trim(), "Introduz o código de 6 dígitos do email.")}>
          Já tenho o código
        </button>
        <Link href="/login" className="auth-link">
          Voltar ao login
        </Link>
      </div>
    </form>
  );
}
