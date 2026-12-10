import type { Metadata } from "next";
import Link from "next/link";
import { Fraunces, Outfit } from "next/font/google";
import { MarketingShell } from "@/components/marketing-shell";

const display = Fraunces({ subsets: ["latin"], variable: "--font-display" });
const sans = Outfit({ subsets: ["latin"], variable: "--font-marketing" });

export const metadata: Metadata = {
  title: "Privacidade",
  alternates: { canonical: "/privacidade" },
  description: "O que o QR Menu guarda da conta do restaurante e dos pedidos da mesa.",
};

export default function PrivacyPage() {
  return (
    <div className={`${display.variable} ${sans.variable}`}>
      <MarketingShell>
        <article className="mx-auto max-w-2xl px-6 py-16 sm:px-10">
          <h1 className="display text-5xl">Privacidade</h1>
          <div className="mt-8 space-y-6 text-sm leading-6">
            <p>Guardamos o nome, o email e a palavra-passe da conta, e o restaurante ligado a ela.</p>
            <p>Quem está na mesa não cria conta. O pedido pode trazer uma nota escrita por essa pessoa.</p>
            <p>O pagamento do plano passa por um serviço de cobrança. O número do cartão não fica connosco.</p>
            <p>Podes pedir uma cópia dos dados da conta ou o fecho dela. Os pedidos do estabelecimento mantêm-se, porque são o registo do serviço.</p>
            <p>
              <Link href="/termos" className="underline">
                Termos
              </Link>
            </p>
          </div>
        </article>
      </MarketingShell>
    </div>
  );
}
