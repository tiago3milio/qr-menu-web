"use client";

import { FormEvent, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import { homeFor, isRole, type Role } from "@/lib/roles";
import { writeSession } from "@/lib/session";
import { Button, Field, controlClass } from "@/components/form-kit";
import { useResendWait } from "@/components/use-resend-wait";
import { useErrorToast } from "@/lib/toast";

export function ChooseNewPassword({
  email,
  initialWait = 0,
  onVerified,
  onDone,
  onChangeEmail,
}: {
  email: string;
  initialWait?: number;
  onVerified: (ok: boolean) => void;
  onDone: () => void;
  onChangeEmail: () => void;
}) {
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [verified, setVerified] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useErrorToast(error);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<"check" | "code" | "save" | null>(null);
  const router = useRouter();
  const { wait, start } = useResendWait(initialWait);
  const checkId = useRef(0);

  function markVerified(ok: boolean) {
    setVerified(ok);
    onVerified(ok);
  }

  async function resend(event: FormEvent) {
    event.preventDefault();
    if (wait > 0) return;
    setBusy("code");
    setError(null);
    setNotice(null);
    try {
      const result = await api<{ message: string }>("/api/auth/forgot-password", {
        token: null,
        body: { email },
      });
      start();
      markVerified(false);
      setCode("");
      setNotice(result.message);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Não foi possível enviar o código.");
    } finally {
      setBusy(null);
    }
  }

  async function confirmCode(nextCode: string) {
    if (nextCode.length !== 6) return;
    const id = ++checkId.current;
    setBusy("check");
    setError(null);
    try {
      await api<{ message: string }>("/api/auth/verify-reset-code", {
        token: null,
        body: { email, code: nextCode },
      });
      if (checkId.current !== id) return;
      markVerified(true);
    } catch (reason) {
      if (checkId.current !== id) return;
      markVerified(false);
      setError(reason instanceof ApiError ? reason.message : "Não foi possível confirmar o código.");
    } finally {
      if (checkId.current === id) setBusy(null);
    }
  }

  async function resetPassword(event: FormEvent) {
    event.preventDefault();
    if (password !== confirmation) {
      setError("As palavras-passe não coincidem.");
      return;
    }
    setBusy("save");
    setError(null);
    try {
      await api<{ message: string }>("/api/auth/reset-password", {
        token: null,
        body: { email, code, password },
      });
      try {
        const result = await api<{
          user: { id: string; name: string; email: string; role: string; restaurantId: string | null };
        }>("/api/auth/login", {
          token: null,
          body: { email, password },
        });
        if (!isRole(result.user.role)) {
          onDone();
          return;
        }
        const role: Role = result.user.role;
        writeSession({ ...result.user, role });
        router.replace(homeFor(role));
      } catch {
        onDone();
      }
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Não foi possível guardar a palavra-passe.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      {notice ? <p className="rounded-2xl bg-emerald-500/10 px-3 py-2 text-sm text-emerald-100">{notice}</p> : null}
      <p className="text-sm text-slate-300">{email}</p>
      <form onSubmit={(event) => void resend(event)}>
        <Button type="submit" variant="ghost" className="w-full" disabled={busy !== null || wait > 0}>
          {busy === "code" ? "A enviar…" : wait > 0 ? `Podes reenviar em ${wait}s` : "Enviar outro código"}
        </Button>
      </form>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void confirmCode(code);
        }}
        className="space-y-4"
      >
        <Field label="Código de 6 dígitos">
          <input
            className={`${controlClass} text-center text-lg tracking-[0.3em]`}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            pattern="\d{6}"
            placeholder="000000"
            value={code}
            onChange={(event) => {
              const next = event.target.value.replace(/\D/g, "").slice(0, 6);
              setCode(next);
              if (verified) markVerified(false);
              if (next.length === 6) void confirmCode(next);
            }}
            required
          />
        </Field>
        {busy === "check" ? <p className="text-sm text-slate-400">A confirmar o código…</p> : null}
      </form>
      {verified ? (
        <form onSubmit={(event) => void resetPassword(event)} className="space-y-4">
          <Field label="Palavra-passe nova">
            <input
              className={controlClass}
              type="password"
              autoComplete="new-password"
              minLength={10}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </Field>
          <p className="-mt-2 text-xs text-slate-400">Pelo menos 10 caracteres, com uma letra e um número.</p>
          <Field label="Confirmar palavra-passe">
            <input
              className={controlClass}
              type="password"
              autoComplete="new-password"
              minLength={10}
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              required
            />
          </Field>
          <Button type="submit" className="w-full" disabled={busy !== null}>
            {busy === "save" ? "A guardar…" : "Guardar palavra-passe"}
          </Button>
        </form>
      ) : null}
      <button type="button" onClick={onChangeEmail} className="block w-full text-center text-sm text-slate-400 hover:text-white">
        Usar outro email
      </button>
    </div>
  );
}
