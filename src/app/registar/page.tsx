import type { Metadata } from "next";
import { AuthLayout } from "@/components/auth-layout";
import { RegisterForm } from "@/components/register-form";

export const metadata: Metadata = {
  title: "Criar restaurante",
  description: "Cria a conta do estabelecimento. A mensalidade é de 29 €.",
  alternates: { canonical: "/registar" },
};

export default function RegisterPage() {
  return (
    <AuthLayout>
      <RegisterForm />
    </AuthLayout>
  );
}
