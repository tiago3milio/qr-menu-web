import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthLayout } from "@/components/auth-layout";
import { LoginForm } from "@/components/login-form";

export const metadata: Metadata = {
  title: "Entrar",
  description: "Entra na área do restaurante ou da cozinha.",
  alternates: { canonical: "/login" },
};

export default function LoginPage() {
  return (
    <AuthLayout>
      <Suspense fallback={<p className="auth-wait">A abrir…</p>}>
        <LoginForm />
      </Suspense>
    </AuthLayout>
  );
}
