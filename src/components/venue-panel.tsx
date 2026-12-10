"use client";

import { FormEvent, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { notifyError, notifySuccess } from "@/lib/notify";
import type { RestaurantProfile } from "@/lib/types";
import { ImageField } from "@/components/image-field";
import { Field, controlClass } from "@/components/form-kit";
import { SubmitLabel } from "@/components/submit-label";
import { Button as UiButton } from "@/components/ui/button";

const TIMEZONES = ["Europe/Lisbon", "Atlantic/Azores", "Atlantic/Madeira", "Europe/London", "Europe/Madrid", "Europe/Paris", "UTC"];

function ColorPicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <Field label={label}>
      <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#070b14] px-2 py-2">
        <input
          type="color"
          value={value}
          aria-label={label}
          onChange={(event) => onChange(event.target.value)}
          className="size-9 cursor-pointer overflow-hidden rounded-lg border-0 bg-transparent p-0"
        />
        <input
          className="min-w-0 flex-1 bg-transparent font-mono text-sm text-slate-200 outline-none"
          value={value}
          maxLength={7}
          spellCheck={false}
          onChange={(event) => {
            const next = event.target.value;
            if (next === "" || /^#[0-9a-fA-F]{0,6}$/.test(next)) onChange(next.startsWith("#") ? next : `#${next}`);
          }}
          onBlur={() => {
            if (!/^#[0-9a-fA-F]{6}$/.test(value)) onChange("#1f3d32");
          }}
        />
        <span className="size-6 shrink-0 rounded-md border border-white/10" style={{ backgroundColor: value }} aria-hidden />
      </div>
    </Field>
  );
}

export function VenuePanel({
  restaurant,
  onSaved,
}: {
  restaurant: RestaurantProfile;
  onSaved: () => Promise<void>;
}) {
  const [name, setName] = useState(restaurant.name);
  const [slug, setSlug] = useState(restaurant.slug);
  const [logoUrl, setLogoUrl] = useState(restaurant.logoUrl ?? "");
  const [primaryColor, setPrimaryColor] = useState(restaurant.primaryColor ?? "#1f3d32");
  const [accentColor, setAccentColor] = useState(restaurant.accentColor ?? "#10b981");
  const [openingHours, setOpeningHours] = useState(restaurant.openingHours ?? "");
  const [timezone, setTimezone] = useState(restaurant.timezone || "Europe/Lisbon");
  const [saving, setSaving] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (logoUrl.trim() && !/^https?:\/\//.test(logoUrl.trim())) {
      notifyError("O logótipo tem de ser um URL http ou https.");
      return;
    }
    if (!/^#[0-9a-fA-F]{6}$/.test(primaryColor) || !/^#[0-9a-fA-F]{6}$/.test(accentColor)) {
      notifyError("As cores têm de estar no formato #RRGGBB.");
      return;
    }
    setSaving(true);
    try {
      await api("/api/restaurants/me", {
        method: "PATCH",
        body: {
          name: name.trim(),
          slug: slug.trim().toLowerCase().replace(/\s+/g, "-"),
          logoUrl: logoUrl.trim() || null,
          primaryColor,
          accentColor,
          openingHours: openingHours.trim() || null,
          timezone,
        },
      });
      notifySuccess("Estabelecimento atualizado.");
      await onSaved();
    } catch (reason) {
      notifyError(reason instanceof ApiError ? reason.message : "Não foi possível gravar o estabelecimento.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={(event) => void onSubmit(event)} className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <article className="space-y-4 rounded-xl border border-white/10 bg-[#0c121c] p-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Identidade visual</h2>
            <p className="mt-1 text-xs text-slate-500">Nome público, slug do menu, logótipo e cores do QR.</p>
          </div>
          <Field label="Nome">
            <input className={controlClass} value={name} required minLength={2} onChange={(event) => setName(event.target.value)} />
          </Field>
          <Field label="Slug">
            <input className={controlClass} value={slug} required minLength={2} onChange={(event) => setSlug(event.target.value)} />
          </Field>
          <div className="rounded-xl border border-dashed border-white/15 bg-[#070b14] p-3">
            <ImageField label="Logótipo" kind="logo" value={logoUrl} onChange={setLogoUrl} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <ColorPicker label="Cor principal" value={primaryColor} onChange={setPrimaryColor} />
            <ColorPicker label="Cor de destaque" value={accentColor} onChange={setAccentColor} />
          </div>
        </article>

        <article className="space-y-4 rounded-xl border border-white/10 bg-[#0c121c] p-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Operações</h2>
            <p className="mt-1 text-xs text-slate-500">Horário e fuso usados no menu público e nas categorias.</p>
          </div>
          <Field label="Horário">
            <input
              className={controlClass}
              value={openingHours}
              maxLength={200}
              placeholder="12:00–23:00"
              onChange={(event) => setOpeningHours(event.target.value)}
            />
          </Field>
          <Field label="Fuso horário do menu">
            <select className={controlClass} value={timezone} onChange={(event) => setTimezone(event.target.value)}>
              {TIMEZONES.map((zone) => (
                <option key={zone} value={zone}>
                  {zone}
                </option>
              ))}
            </select>
          </Field>
          <div className="rounded-xl border border-white/10 bg-[#070b14] p-3">
            <p className="text-[11px] uppercase tracking-[0.08em] text-slate-500">Pré-visualização</p>
            <div className="mt-3 flex items-center gap-3">
              <div
                className="grid size-12 place-items-center overflow-hidden rounded-xl border border-white/10 bg-cover bg-center text-sm font-semibold"
                style={{
                  backgroundColor: primaryColor,
                  backgroundImage: logoUrl ? `url("${logoUrl}")` : undefined,
                  color: accentColor,
                }}
              >
                {logoUrl ? null : name.slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{name || "Restaurante"}</p>
                <p className="truncate font-mono text-[11px] text-slate-500">/m/{slug || "…"}</p>
              </div>
              <span className="ml-auto size-3 rounded-full" style={{ backgroundColor: accentColor }} aria-hidden />
            </div>
          </div>
        </article>
      </div>

      <div className="flex justify-end">
        <UiButton type="submit" disabled={saving}>
          <SubmitLabel loading={saving} idle="Guardar estabelecimento" busy="A gravar…" />
        </UiButton>
      </div>
    </form>
  );
}
