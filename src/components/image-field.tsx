"use client";

import { useRef, useState } from "react";
import { ApiError, uploadImage } from "@/lib/api";
import { Button } from "@/components/form-kit";
import { useErrorToast } from "@/lib/toast";

export function ImageField({
  label,
  value,
  kind,
  onChange,
}: {
  label: string;
  value: string;
  kind: "logo" | "dish";
  onChange: (url: string) => void;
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
