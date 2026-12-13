"use client";

import { FormEvent, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { useErrorToast } from "@/lib/toast";
import { readSession, writeSession } from "@/lib/session";
import { AuthLayout } from "@/components/auth-layout";
import { AuthCard } from "@/components/auth-card";
import { AuthLogoUpload } from "@/components/auth-logo-upload";
import { SignOutButton } from "@/components/sign-out-button";

function slugify(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function RestaurantSetup({ onReady }: { onReady: () => void }) {
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [logoUrl, setLogoUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  useErrorToast(error);
  const [saving, setSaving] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const session = readSession();
    if (!session) return;
    if (logoUrl.trim() && !/^https?:\/\//.test(logoUrl.trim())) {
      setError("O logótipo tem de ser um URL http ou https.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const result = await api<{ restaurant: { id: string } }>("/api/restaurants", {
        body: {
          name: name.trim(),
          slug: slugify(slug || name),
          logoUrl: logoUrl.trim() || undefined,
        },
      });
      writeSession({ ...session.user, restaurantId: result.restaurant.id });
      onReady();
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Não foi possível criar o restaurante.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AuthLayout>
      <AuthCard
        wide
        badge="Gestor"
        title="O teu restaurante"
        lead="Esta conta fica associada como gestor. O menu público abre em /m/slug."
        headerAction={<SignOutButton tone="auth" />}
      >
        <form onSubmit={(event) => void onSubmit(event)} className="grid gap-4">
          <label className="auth-field">
            Nome
            <input
              className="auth-input"
              value={name}
              required
              minLength={2}
              placeholder="Casa da Praça"
              autoComplete="organization"
              onChange={(event) => {
                const next = event.target.value;
                setName(next);
                if (!slugTouched) setSlug(slugify(next));
              }}
            />
          </label>
          <label className="auth-field">
            Slug
            <div className="auth-input-group">
              <span className="auth-input-prefix" aria-hidden>
                /m/
              </span>
              <input
                className="auth-input auth-input-suffix"
                value={slug}
                required
                minLength={2}
                placeholder="casa-da-praca"
                autoComplete="off"
                spellCheck={false}
                onChange={(event) => {
                  setSlugTouched(true);
                  setSlug(slugify(event.target.value));
                }}
              />
            </div>
          </label>
          <AuthLogoUpload value={logoUrl} onChange={setLogoUrl} />
          {error ? (
            <p role="alert" className="auth-alert">
              {error}
            </p>
          ) : null}
          <button type="submit" className="auth-submit" disabled={saving} aria-busy={saving}>
            {saving ? "A criar…" : "Associar restaurante"}
          </button>
        </form>
      </AuthCard>
    </AuthLayout>
  );
}