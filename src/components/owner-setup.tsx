"use client";

import { FormEvent, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { useErrorToast } from "@/lib/toast";
import { readSession, writeSession } from "@/lib/session";
import { ImageField } from "@/components/image-field";
import { Button, Field, controlClass } from "@/components/form-kit";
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
    <main className="grid min-h-screen place-items-center bg-[#070b14] px-4 text-slate-100">
      <form onSubmit={(event) => void onSubmit(event)} className="w-full max-w-md space-y-4 rounded-3xl border border-white/10 bg-[#101826] p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.16em] text-emerald-400">Gestor</p>
            <h1 className="mt-2 text-2xl font-semibold">O teu restaurante</h1>
            <p className="mt-2 text-sm text-slate-400">Esta conta fica associada como gestor. O menu público abre em /m/slug.</p>
          </div>
          <SignOutButton />
        </div>
        <Field label="Nome">
          <input
            className={controlClass}
            value={name}
            required
            minLength={2}
            onChange={(event) => {
              const next = event.target.value;
              setName(next);
              if (!slugTouched) setSlug(slugify(next));
            }}
          />
        </Field>
        <Field label="Slug">
          <input
            className={controlClass}
            value={slug}
            required
            minLength={2}
            onChange={(event) => {
              setSlugTouched(true);
              setSlug(slugify(event.target.value));
            }}
          />
        </Field>
        <ImageField label="Logótipo" kind="logo" value={logoUrl} onChange={setLogoUrl} />
        <Button type="submit" className="w-full" disabled={saving}>
          {saving ? "A criar…" : "Associar restaurante"}
        </Button>
      </form>
    </main>
  );
}
