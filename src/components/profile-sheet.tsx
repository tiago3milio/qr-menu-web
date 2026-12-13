"use client";

import { FormEvent, useId, useState, useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Circle, Eye, EyeOff, Lock, User } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { notifyError, notifySuccess } from "@/lib/notify";
import { roleLabel, type Role } from "@/lib/roles";
import { parseSession, readSessionRaw, subscribeSession, writeSession } from "@/lib/session";
import { SubmitLabel } from "@/components/submit-label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";

type ProfilePayload = {
  id: string;
  name: string;
  email: string;
  role: Role;
  restaurantId: string | null;
};

const fieldInputClass =
  "w-full rounded-xl border border-[rgba(16,36,28,0.22)] bg-white px-3 py-2.5 text-sm text-[#122b22] outline-none transition placeholder:text-[#6b7a72] focus:border-[#1f3d32] focus:ring-2 focus:ring-[#1f3d32]/15";

function ProfilePasswordInput({
  label,
  value,
  onChange,
  autoComplete,
  placeholder = "••••••••••",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  placeholder?: string;
}) {
  const id = useId();
  const [visible, setVisible] = useState(false);

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.06em] text-[#3d5246]">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          autoComplete={autoComplete}
          placeholder={placeholder}
          required
          className={`${fieldInputClass} pr-10`}
        />
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? "Ocultar palavra-passe" : "Mostrar palavra-passe"}
          aria-pressed={visible}
          className="absolute top-1/2 right-2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-[#3d5246] transition hover:bg-[#1f3d32]/10 hover:text-[#122b22]"
        >
          {visible ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
        </button>
      </div>
    </div>
  );
}

function RuleRow({ met, label }: { met: boolean; label: string }) {
  return (
    <li className={`flex items-center gap-2 text-xs font-medium ${met ? "text-emerald-800" : "text-[#6b7a72]"}`}>
      {met ? (
        <span className="grid size-4 shrink-0 place-items-center rounded-full bg-emerald-600 text-white">
          <Check className="size-2.5" aria-hidden />
        </span>
      ) : (
        <Circle className="size-4 shrink-0 text-[#6b7a72]/50" aria-hidden />
      )}
      <span>{label}</span>
    </li>
  );
}

export function ProfileSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const raw = useSyncExternalStore(subscribeSession, () => readSessionRaw() ?? "", () => "");
  const session = parseSession(raw || null);

  const profileQuery = useQuery({
    queryKey: ["me-profile", session?.user.id ?? ""],
    queryFn: () => api<ProfilePayload>("/api/me"),
    enabled: open && Boolean(session?.user.id),
    staleTime: 60_000,
  });

  const activeUser = profileQuery.data ?? session?.user ?? null;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="dashboard-drawer flex h-full max-h-dvh w-full flex-col overflow-hidden border-[rgba(31,61,50,0.14)] bg-[#faf7f2]! p-0 text-[#122b22]! shadow-2xl sm:max-w-lg!"
      >
        <SheetHeader className="shrink-0 border-b border-[rgba(31,61,50,0.12)] bg-white px-6 py-5 text-left">
          <div className="flex items-center justify-between gap-3 pr-8">
            <SheetTitle
              className="text-2xl! font-medium! tracking-[-0.02em]! text-[#122b22]!"
              style={{ fontFamily: "var(--font-display), serif" }}
            >
              O meu perfil
            </SheetTitle>
            {activeUser ? (
              <span className="inline-flex shrink-0 items-center rounded-full border border-[#1f3d32]/20 bg-[#1f3d32]/10 px-2.5 py-1 text-xs font-semibold text-[#1f3d32]">
                {roleLabel(activeUser.role)}
              </span>
            ) : null}
          </div>
          <SheetDescription className="text-sm! text-[#3d5246]!">
            Gere os teus dados pessoais e a segurança da tua conta.
          </SheetDescription>
        </SheetHeader>

        <div className="min-h-0 flex-1 overflow-y-auto bg-[#faf7f2] px-6 py-5">
          {activeUser ? (
            <div className="space-y-5">
              <PersonalInfoSection
                key={`${activeUser.id}-${activeUser.name}-${activeUser.email}`}
                initialName={activeUser.name}
                email={activeUser.email}
                role={activeUser.role}
                impersonatedBy={session?.user.impersonatedBy ?? null}
              />
              <PasswordSecuritySection />
            </div>
          ) : (
            <div className="rounded-2xl border border-[rgba(31,61,50,0.12)] bg-white p-6 text-center text-sm text-[#3d5246]">
              A carregar os dados da conta…
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function PersonalInfoSection({
  initialName,
  email,
  role,
  impersonatedBy,
}: {
  initialName: string;
  email: string;
  role: Role;
  impersonatedBy: string | null;
}) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(initialName);
  const [saving, setSaving] = useState(false);

  const trimmed = name.trim();
  const dirty = trimmed !== initialName.trim();
  const valid = trimmed.length >= 2;
  const initial = (trimmed || initialName).charAt(0).toUpperCase() || "C";

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!valid || !dirty) return;
    setSaving(true);
    try {
      const updated = await api<ProfilePayload>("/api/me", {
        method: "PATCH",
        body: { name: trimmed },
      });
      writeSession({
        id: updated.id,
        name: updated.name,
        email: updated.email,
        role: updated.role,
        restaurantId: updated.restaurantId,
        impersonatedBy,
      });
      queryClient.setQueryData(["me-profile", updated.id], updated);
      notifySuccess("Perfil atualizado.");
    } catch (reason) {
      notifyError(reason instanceof ApiError ? reason.message : "Não foi possível atualizar o perfil.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={(event) => void onSubmit(event)}
      className="space-y-4 rounded-2xl border border-[rgba(31,61,50,0.12)] bg-white p-5 shadow-xs"
    >
      <div className="flex items-center gap-3">
        <div className="grid size-11 shrink-0 place-items-center rounded-full bg-[#1f3d32] text-sm font-semibold text-[#faf7f2]">
          {initial}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <User className="size-4 text-[#3d5246]" aria-hidden />
            <h3 className="text-base font-semibold text-[#122b22]">Dados pessoais</h3>
          </div>
          <p className="mt-0.5 text-xs text-[#3d5246]">
            Função atual: <span className="font-semibold text-[#122b22]">{roleLabel(role)}</span>
          </p>
        </div>
      </div>

      <div className="space-y-3.5 pt-1">
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.06em] text-[#3d5246]">Nome</span>
          <input
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            minLength={2}
            maxLength={120}
            className={fieldInputClass}
          />
        </label>

        <div>
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.06em] text-[#3d5246]">Email</span>
          <input
            type="email"
            value={email}
            readOnly
            aria-readonly="true"
            className={`${fieldInputClass} cursor-not-allowed bg-[#faf7f2]! text-[#3d5246]!`}
          />
          <p className="mt-1.5 text-xs text-[#6b7a72]">O email de acesso não pode ser alterado nesta secção.</p>
        </div>
      </div>

      <div className="pt-1">
        <button type="submit" disabled={saving || !dirty || !valid} className="dashboard-btn-forest w-full text-sm sm:w-auto">
          <SubmitLabel loading={saving} idle="Guardar alterações" busy="A guardar…" />
        </button>
      </div>
    </form>
  );
}

function PasswordSecuritySection() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const hasMinLength = newPassword.length >= 10;
  const hasLetterAndNumber = /[A-Za-z]/.test(newPassword) && /\d/.test(newPassword);
  const matchesConfirm = confirmPassword.length > 0 && newPassword === confirmPassword;
  const canSubmit = Boolean(currentPassword) && hasMinLength && hasLetterAndNumber && matchesConfirm && !saving;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    if (!hasMinLength || !hasLetterAndNumber) {
      setFormError("A nova palavra-passe precisa de pelo menos 10 caracteres, 1 letra e 1 número.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setFormError("A confirmação da nova palavra-passe não coincide.");
      return;
    }
    setSaving(true);
    try {
      await api("/api/me/password", {
        method: "PATCH",
        body: { currentPassword, newPassword },
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      notifySuccess("Palavra-passe atualizada com sucesso.");
    } catch (reason) {
      const message = reason instanceof ApiError ? reason.message : "Não foi possível atualizar a palavra-passe.";
      setFormError(message);
      notifyError(message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={(event) => void onSubmit(event)}
      className="space-y-4 rounded-2xl border border-[rgba(31,61,50,0.12)] bg-white p-5 shadow-xs"
    >
      <div>
        <div className="flex items-center gap-2">
          <Lock className="size-4 text-[#3d5246]" aria-hidden />
          <h3 className="text-base font-semibold text-[#122b22]">Segurança</h3>
        </div>
        <p className="mt-0.5 text-xs text-[#3d5246]">Atualiza a tua palavra-passe de acesso à plataforma.</p>
      </div>

      {formError ? (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
          {formError}
        </p>
      ) : null}

      <div className="space-y-3.5">
        <ProfilePasswordInput
          label="Palavra-passe atual"
          value={currentPassword}
          onChange={(value) => {
            setCurrentPassword(value);
            if (formError) setFormError(null);
          }}
          autoComplete="current-password"
        />
        <ProfilePasswordInput
          label="Nova palavra-passe"
          value={newPassword}
          onChange={(value) => {
            setNewPassword(value);
            if (formError) setFormError(null);
          }}
          autoComplete="new-password"
        />
        <ProfilePasswordInput
          label="Confirmar nova palavra-passe"
          value={confirmPassword}
          onChange={(value) => {
            setConfirmPassword(value);
            if (formError) setFormError(null);
          }}
          autoComplete="new-password"
        />
      </div>

      <ul className="space-y-1.5 rounded-xl border border-[rgba(31,61,50,0.1)] bg-[#faf7f2] px-3.5 py-3" aria-label="Requisitos da nova palavra-passe">
        <RuleRow met={hasMinLength} label="Pelo menos 10 caracteres" />
        <RuleRow met={hasLetterAndNumber} label="Pelo menos 1 letra e 1 número" />
        <RuleRow met={matchesConfirm} label="As novas palavras-passe coincidem" />
      </ul>

      <div className="pt-1">
        <button type="submit" disabled={!canSubmit} className="dashboard-btn-forest w-full text-sm sm:w-auto">
          <SubmitLabel loading={saving} idle="Atualizar palavra-passe" busy="A atualizar…" />
        </button>
      </div>
    </form>
  );
}
