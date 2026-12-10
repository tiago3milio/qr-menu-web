import type { Metadata } from "next";
import Link from "next/link";
import { Fraunces, Outfit } from "next/font/google";
import { MarketingShell } from "@/components/marketing-shell";

const display = Fraunces({ subsets: ["latin"], variable: "--font-display" });
const sans = Outfit({ subsets: ["latin"], variable: "--font-marketing" });

export const metadata: Metadata = {
  title: "Termos",
  alternates: { canonical: "/termos" },
  description: "O que o restaurante aceita ao usar o QR Menu.",
};

export default function TermsPage() {
  return (
    <div className={`${display.variable} ${sans.variable}`}>
      <MarketingShell>
        <article className="mx-auto max-w-2xl px-6 py-16 sm:px-10">
          <h1 className="display text-5xl">Termos</h1>
          <div className="mt-8 space-y-6 text-sm leading-6">
            <p>O QR Menu é a ementa, os pedidos e o ecrã da cozinha do teu restaurante. A conta é do estabelecimento.</p>
            <p>O plano Essencial custa 29 € por mês. Se cancelares, o estabelecimento continua até ao fim do mês já pago.</p>
            <p>Os preços, os alergénios e o que está disponível são da responsabilidade do restaurante. Nós não cozinhamos nem levamos a mesa.</p>
            <p>A conta serve só o teu estabelecimento. Não a uses para ver dados de outro restaurante nem para sobrecarregar o serviço.</p>
            <p>Se uma conta puser as outras em risco, podemos suspendê-la. O que guardamos está na página de privacidade.</p>
            <p>
              <Link href="/privacidade" className="underline">
                Privacidade
              </Link>
            </p>
          </div>
        </article>
      </MarketingShell>
    </div>
  );
}
