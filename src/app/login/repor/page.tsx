import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthLayout } from "@/components/auth-layout";
import { ResetPasswordForm } from "@/components/reset-password-form";

export const metadata: Metadata = {
  title: "Nova palavra-passe",
  description: "Usa o código de 6 dígitos para escolheres uma palavra-passe nova.",
  robots: { index: false, follow: false },
};

export default function ResetPasswordPage() {
  return (
    <AuthLayout>
      <Suspense fallback={<p className="auth-wait">A abrir…</p>}>
        <ResetPasswordForm />
      </Suspense>
    </AuthLayout>
  );
}
