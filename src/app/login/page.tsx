import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "@/components/login-form";

export const metadata: Metadata = {
  title: "Entrar",
  description: "Entra na área do restaurante ou da cozinha.",
  alternates: { canonical: "/login" },
};

export default function LoginPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-[#070b14] px-4">
      <Suspense fallback={<p className="text-sm text-slate-400">A abrir…</p>}>
        <LoginForm />
      </Suspense>
    </main>
  );
}
