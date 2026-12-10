"use client";

export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="grid min-h-screen place-items-center bg-[#070b14] px-6 text-slate-100">
      <div className="max-w-md">
        <h1 className="text-3xl font-semibold">Algo correu mal</h1>
        <p className="mt-3 text-sm text-slate-400">Não foi possível mostrar esta página. Podes tentar outra vez.</p>
        <button type="button" onClick={reset} className="mt-6 border-b border-current pb-1 text-sm">
          Tentar outra vez
        </button>
      </div>
    </main>
  );
}
