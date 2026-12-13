import type { Metadata } from "next";
import Link from "next/link";
import { Fraunces, Outfit } from "next/font/google";
import { FaqList } from "@/components/faq-list";
import { MarketingShell } from "@/components/marketing-shell";

export const metadata: Metadata = {
  title: { absolute: "QR Menu" },
  description: "O cliente lÃª a ementa no telemÃ³vel. O pedido aparece na cozinha. O estabelecimento fica na tua Ã¡rea.",
  alternates: { canonical: "/" },
};

const display = Fraunces({ subsets: ["latin"], variable: "--font-display" });
const sans = Outfit({ subsets: ["latin"], variable: "--font-marketing" });

const courses = [
  {
    name: "Entradas",
    dishes: [
      ["Couve salteada", "4,50"],
      ["PÃ£o e azeite", "2,00"],
    ],
  },
  {
    name: "Pratos",
    dishes: [
      ["Arroz de marisco", "18,00"],
      ["Bacalhau Ã  brÃ¡s", "14,50"],
    ],
  },
  {
    name: "Sobremesa",
    dishes: [["Laranja com canela", "3,50"]],
  },
];

const moments = [
  ["01", "Mesa", "O cliente abre o cÃ³digo da mesa, vÃª os preÃ§os e pede. NÃ£o cria conta nem instala nada."],
  ["02", "Cozinha", "O pedido aparece no ecrÃ£ da cozinha e segue atÃ© sair para a sala."],
  ["03", "Estabelecimento", "A ementa, a equipa e a mensalidade ficam na tua Ã¡rea."],
];

const checks: { title: string; lines: string[] }[] = [
  { title: "Na sala", lines: ["Um cÃ³digo em cada mesa", "PreÃ§os Ã  vista", "O pedido sai do telemÃ³vel"] },
  { title: "Na cozinha", lines: ["Os pedidos entram ao vivo", "VÃªs o que ainda falta", "Um ecrÃ£ para o serviÃ§o"] },
];

export default function HomePage() {
  return (
    <div className={`${display.variable} ${sans.variable}`}>
      <MarketingShell>
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-6 py-12 sm:px-10 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,24rem)] lg:py-16">
          <div className="rise">
            <p className="text-sm tracking-[0.18em] uppercase opacity-70">Sala e cozinha</p>
            <h1 className="display mt-3 max-w-xl text-5xl leading-[0.95] sm:text-6xl">
              A mesa pede.
              <br />
              A cozinha vÃª.
            </h1>
            <p className="mt-4 max-w-md text-lg leading-snug">
              O cliente lÃª a ementa no telemÃ³vel. O pedido aparece na cozinha. Tu ficas com o estabelecimento.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-5">
              <Link href="/registar" className="cta inline-flex items-center">
                Criar restaurante
              </Link>
              <Link href="/login" className="text-sm underline-offset-4 hover:underline">
                JÃ¡ tenho conta
              </Link>
            </div>
          </div>
          <figure className="sheet rise rise-late px-6 py-7 sm:px-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs tracking-[0.18em] uppercase opacity-60">Mesa 4 Â· Casa da PraÃ§a</p>
                <p className="display mt-2 text-3xl">Ementa</p>
              </div>
              <p className="text-sm tabular-nums opacity-70">20:14</p>
            </div>
            <div className="mt-5 space-y-4">
              {courses.map((course) => (
                <div key={course.name}>
                  <p className="text-xs tracking-[0.16em] uppercase opacity-55">{course.name}</p>
                  <ul>
                    {course.dishes.map(([name, price]) => (
                      <li key={name} className="flex items-baseline justify-between gap-4 border-b border-current/15 py-1.5">
                        <span className="display text-lg">{name}</span>
                        <span className="text-sm tabular-nums">{price}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <p className="mt-4 flex items-center justify-between gap-3 text-sm">
              <span className="flex items-center gap-2">
                <span className="size-2 rounded-full bg-current" />
                Pedido 18 Â· a fazer
              </span>
              <span className="tabular-nums opacity-70">4 min</span>
            </p>
          </figure>
        </section>

        <section id="estabelecimento" className="band scroll-mt-20">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-6 py-14 sm:px-10 lg:grid-cols-[minmax(0,1.2fr)_16rem]">
            <div>
              <h2 className="display text-4xl sm:text-5xl">O estabelecimento, no mesmo sÃ­tio</h2>
              <p className="mt-4 max-w-xl text-base leading-7">
                A mesa deixa de ficar Ã  espera de quem anota. A cozinha deixa de reler o bloco a meio do serviÃ§o.
              </p>
              <div className="mt-8 grid gap-8 sm:grid-cols-2">
                {checks.map(({ title, lines }) => (
                  <div key={title}>
                    <p className="display text-2xl">{title}</p>
                    <ul className="mt-3 space-y-2 text-sm">
                      {lines.map((line) => (
                        <li key={line} className="flex gap-2">
                          <span aria-hidden="true">âœ“</span>
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
            <div className="mx-auto grid size-56 place-items-center rounded-full border border-current/20 text-center">
              <div>
                <p className="text-xs tracking-[0.16em] uppercase opacity-60">Cozinha</p>
                <p className="display mt-2 text-3xl">Mesa 4</p>
                <p className="mt-2 text-sm">Arroz de marisco</p>
                <p className="mt-1 text-sm opacity-70">a preparar Â· 4 min</p>
              </div>
            </div>
          </div>
          <div className="flex justify-center px-6 pb-14">
            <Link
              href="/registar"
              className="inline-flex items-center bg-(--band-btn) px-4 py-3 text-sm text-(--band-btn-ink)"
            >
              Criar restaurante
            </Link>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 py-14 sm:px-10">
          <h2 className="display text-center text-4xl sm:text-5xl">TrÃªs momentos</h2>
          <ol className="mt-10 grid gap-8 sm:grid-cols-3">
            {moments.map(([index, title, copy]) => (
              <li key={index} className="text-center">
                <p className="mx-auto grid size-16 place-items-center rounded-full border border-current/25 text-sm">{index}</p>
                <p className="display mt-4 text-3xl">{title}</p>
                <p className="mx-auto mt-2 max-w-xs text-sm leading-6">{copy}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="preco" className="scroll-mt-20 border-t border-current/15">
          <div className="mx-auto grid max-w-6xl items-center gap-8 px-6 py-14 sm:px-10 lg:grid-cols-[minmax(0,1fr)_18rem]">
            <div>
              <h2 className="display text-4xl sm:text-5xl">Essencial</h2>
              <p className="display mt-3 text-6xl">29 â‚¬</p>
              <p className="mt-2 max-w-sm text-sm opacity-70">por mÃªs. Se cancelares, o estabelecimento continua atÃ© ao fim do mÃªs jÃ¡ pago.</p>
            </div>
            <div>
              <ul className="space-y-2 text-sm leading-6">
                <li>Ementa e cÃ³digo das mesas</li>
                <li>Pedidos na cozinha, ao vivo</li>
                <li>Contas para a equipa</li>
                <li>Fatura e cartÃ£o na tua Ã¡rea</li>
              </ul>
              <Link href="/registar" className="cta mt-6 inline-flex items-center">
                ComeÃ§ar
              </Link>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-3xl px-6 py-12 sm:px-10">
          <h2 className="display text-4xl">Perguntas</h2>
          <div className="mt-6">
            <FaqList />
          </div>
        </section>

        <footer className="mx-auto flex max-w-6xl gap-6 px-6 py-8 text-sm sm:px-10">
          <Link href="/termos">Termos</Link>
          <Link href="/privacidade">Privacidade</Link>
        </footer>
      </MarketingShell>
    </div>
  );
}
