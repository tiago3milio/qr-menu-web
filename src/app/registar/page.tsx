import type { Metadata } from "next";
import { RegisterForm } from "@/components/register-form";

export const metadata: Metadata = {
  title: "Criar restaurante",
  description: "Cria a conta do estabelecimento. A mensalidade é de 29 €.",
  alternates: { canonical: "/registar" },
};

export default function RegisterPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-[#070b14] px-4 py-10 text-slate-100">
      <RegisterForm />
    </main>
  );
}
