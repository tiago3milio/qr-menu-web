import type { Metadata } from "next";
import { Suspense } from "react";
import { ResetPasswordForm } from "@/components/reset-password-form";

export const metadata: Metadata = {
  title: "Nova palavra-passe",
  description: "Usa o código de 6 dígitos para escolheres uma palavra-passe nova.",
  robots: { index: false, follow: false },
};

export default function ResetPasswordPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-[#0c1c16] px-4 py-10">
      <Suspense fallback={<p className="text-sm text-slate-400">A abrir…</p>}>
        <ResetPasswordForm />
      </Suspense>
    </main>
  );
}
