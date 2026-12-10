import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Página não encontrada",
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center bg-[#070b14] px-6 text-slate-100">
      <div className="max-w-md">
        <p className="text-sm tracking-[0.16em] text-emerald-400 uppercase">404</p>
        <h1 className="mt-3 text-4xl font-semibold">Esta página não existe</h1>
        <p className="mt-3 text-sm leading-6 text-slate-400">O endereço está errado ou a página saiu. A ementa de uma mesa abre pelo código dessa mesa.</p>
        <div className="mt-6 flex flex-wrap gap-4 text-sm">
          <Link href="/" className="border-b border-current pb-1">
            Início
          </Link>
          <Link href="/registar" className="border-b border-current pb-1">
            Criar restaurante
          </Link>
        </div>
      </div>
    </main>
  );
}
