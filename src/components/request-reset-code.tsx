"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { api, ApiError } from "@/lib/api";
import { Button, Field, controlClass } from "@/components/form-kit";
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
      <Field label="Email da conta">
        <input
          className={controlClass}
          type="email"
          autoComplete="username"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
      </Field>
      {error ? (
        <p role="alert" className="text-sm text-red-300">
          {error}
        </p>
      ) : null}
      <Button type="submit" className="w-full" disabled={busy || wait > 0}>
        {busy ? "A enviar…" : wait > 0 ? `Podes reenviar em ${wait}s` : "Enviar código"}
      </Button>
      <button
        type="button"
        className="block w-full text-center text-sm text-emerald-300 hover:text-emerald-200 disabled:text-slate-500"
        disabled={!email.includes("@")}
        onClick={() => onSent(email.trim(), "Introduz o código de 6 dígitos do email.")}
      >
        Já tenho o código
      </button>
      <Link href="/login" className="block text-center text-sm text-slate-400 hover:text-white">
        Voltar ao login
      </Link>
    </form>
  );
}
