"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/form-kit";
import { ChooseNewPassword } from "@/components/choose-new-password";
import { RequestResetCode } from "@/components/request-reset-code";
import { ResetPasswordCard } from "@/components/reset-password-card";

export function ResetPasswordForm() {
  const preset = useSearchParams().get("email")?.trim() ?? "";
  const [sent, setSent] = useState<{ email: string; notice: string; justSent: boolean } | null>(
    preset
      ? {
          email: preset,
          notice: "Introduz o código de 6 dígitos do email. A conta ainda não tem palavra-passe.",
          justSent: false,
        }
      : null,
  );
  const [codeOk, setCodeOk] = useState(false);
  const [done, setDone] = useState(false);

  if (done) {
    return (
      <ResetPasswordCard title="Palavra-passe guardada" lead="Já podes entrar com ela.">
        <Link href="/login" className="block">
          <Button className="w-full">Entrar</Button>
        </Link>
      </ResetPasswordCard>
    );
  }

  if (!sent) {
    return (
      <ResetPasswordCard title="Pedir o código" lead="Enviamos um código de 6 dígitos para o email da conta. Vale 10 minutos.">
        <RequestResetCode
          onSent={(email, notice, justSent = false) => {
            setCodeOk(false);
            setSent({ email, notice, justSent });
          }}
        />
      </ResetPasswordCard>
    );
  }

  return (
    <ResetPasswordCard
      title={codeOk ? "Nova palavra-passe" : "Código"}
      lead={codeOk ? "O código confere. Escolhe a palavra-passe nova." : sent.notice}
    >
      <ChooseNewPassword
        email={sent.email}
        initialWait={sent.justSent ? 30 : 0}
        onVerified={setCodeOk}
        onDone={() => setDone(true)}
        onChangeEmail={() => {
          setCodeOk(false);
          setSent(null);
        }}
      />
    </ResetPasswordCard>
  );
}
