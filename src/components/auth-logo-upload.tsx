"use client";

import { useRef, useState } from "react";
import { ImageUp } from "lucide-react";
import { ApiError, uploadImage } from "@/lib/api";
import { useErrorToast } from "@/lib/toast";

const MAX_BYTES = 5 * 1024 * 1024;
const ACCEPT = "image/jpeg,image/png,image/webp,image/gif,image/svg+xml";

export function AuthLogoUpload({ value, onChange }: { value: string; onChange: (url: string) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  useErrorToast(error);
  const [busy, setBusy] = useState(false);

  async function onFile(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_BYTES) {
      setError("A imagem tem de ter no máximo 5 MB.");
      return;
    }
    if (file.type === "image/svg+xml" || file.name.toLowerCase().endsWith(".svg")) {
      setError("SVG ainda não é suportado. Usa PNG ou JPG.");
      return;
    }
    const allowed = ["image/jpeg", "image/png", "image/webp", "image/gif"];
    if (!allowed.includes(file.type)) {
      setError("Formato não suportado. Usa PNG ou JPG.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      onChange(await uploadImage(file, "logo"));
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Não foi possível enviar a imagem.");
    } finally {
      setBusy(false);
    }
  }

  function pick() {
    if (busy) return;
    inputRef.current?.click();
  }

  return (
    <div className="auth-upload">
      <span className="auth-upload-label">Logótipo</span>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          void onFile(file);
        }}
      />
      {value ? (
        <div className="auth-upload-preview">
          <div
            role="img"
            aria-label="Pré-visualização do logótipo"
            className="auth-upload-thumb"
            style={{ backgroundImage: `url("${value}")` }}
          />
          <div className="auth-upload-actions">
            <button type="button" className="auth-ghost" disabled={busy} onClick={pick}>
              {busy ? "A enviar…" : "Trocar"}
            </button>
            <button type="button" className="auth-ghost" disabled={busy} onClick={() => onChange("")}>
              Remover
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="auth-upload-zone" disabled={busy} onClick={pick}>
          <ImageUp className="auth-upload-icon" size={22} aria-hidden />
          <span className="auth-upload-title">{busy ? "A enviar…" : "Escolher imagem"}</span>
          <span className="auth-upload-hint">PNG, JPG ou SVG até 5 MB</span>
        </button>
      )}
    </div>
  );
}