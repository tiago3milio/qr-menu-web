import { Suspense } from "react";
import { ResetPasswordForm } from "@/components/reset-password-form";

export default function ResetPasswordPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-[#0c1c16] px-4 py-10">
      <Suspense fallback={<p className="text-sm text-slate-400">A abrir…</p>}>
        <ResetPasswordForm />
      </Suspense>
    </main>
  );
}
