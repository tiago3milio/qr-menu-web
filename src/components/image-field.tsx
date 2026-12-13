"use client";

import { useRef, useState } from "react";
import { ImageIcon } from "lucide-react";
import { ApiError, uploadImage } from "@/lib/api";
import { Button } from "@/components/form-kit";
import { useErrorToast } from "@/lib/toast";

export function ImageField({
  label,
  value,
  kind,
  onChange,
  variant = "dark",
}: {
  label: string;
  value: string;
  kind: "logo" | "dish";
  onChange: (url: string) => void;
  variant?: "dark" | "dashboard";
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  useErrorToast(error);
  const [busy, setBusy] = useState(false);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      onChange(await uploadImage(file, kind));
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Não foi possível enviar a imagem.");
    } finally {
      setBusy(false);
    }
  }

  if (variant === "dashboard") {
    return (
      <div className="space-y-2">
        <span className="block text-sm font-medium text-[#122b22]">{label}</span>
        <div className="flex flex-col gap-3 rounded-xl border border-dashed border-[rgba(31,61,50,0.2)] bg-white p-4 sm:flex-row sm:items-center">
          {value ? (
            <div
              role="img"
              aria-label={label}
              className="size-24 shrink-0 rounded-xl border border-[rgba(31,61,50,0.12)] bg-cover bg-center"
              style={{ backgroundImage: `url("${value}")` }}
            />
          ) : (
            <div className="grid size-24 shrink-0 place-items-center rounded-xl border border-[rgba(31,61,50,0.12)] bg-[#f5f0e6] text-[#3d5246]">
              <ImageIcon className="size-8" aria-hidden />
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                void onFile(file);
              }}
            />
            <button
              type="button"
              className="inline-flex items-center justify-center rounded-xl border border-[rgba(31,61,50,0.18)] bg-white px-4 py-2 text-sm font-semibold text-[#122b22] transition hover:bg-[#f5f0e6] disabled:opacity-50"
              disabled={busy}
              onClick={() => inputRef.current?.click()}
            >
              {busy
                ? "A enviar…"
                : value
                  ? kind === "logo"
                    ? "Trocar logótipo"
                    : "Trocar fotografia"
                  : kind === "logo"
                    ? "Escolher logótipo"
                    : "Escolher fotografia"}
            </button>
            {value ? (
              <button
                type="button"
                className="inline-flex items-center justify-center rounded-xl border border-[rgba(31,61,50,0.18)] bg-white px-4 py-2 text-sm font-semibold text-[#122b22] transition hover:bg-[#f5f0e6] disabled:opacity-50"
                disabled={busy}
                onClick={() => onChange("")}
              >
                Remover
              </button>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <span className="block text-sm text-slate-300">{label}</span>
      {value ? (
        <div className="flex items-center gap-3">
          <div
            role="img"
            aria-label={label}
            className="size-16 rounded-2xl bg-cover bg-center bg-slate-800"
            style={{ backgroundImage: `url("${value}")` }}
          />
          <Button variant="ghost" type="button" disabled={busy} onClick={() => onChange("")}>
            Remover
          </Button>
        </div>
      ) : null}
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          void onFile(file);
        }}
      />
      <Button variant="ghost" type="button" disabled={busy} onClick={() => inputRef.current?.click()}>
        {busy ? "A enviar…" : value ? "Trocar imagem" : "Enviar imagem"}
      </Button>
    </div>
  );
}