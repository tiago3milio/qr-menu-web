"use client";

import { FormEvent, useState, type ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { notifyError, notifySuccess } from "@/lib/notify";
import type { RestaurantProfile } from "@/lib/types";
import { EstablishmentLogo } from "@/components/establishment-logo";
import { ImageField } from "@/components/image-field";
import { SubmitLabel } from "@/components/submit-label";

const TIMEZONES = [
  { value: "Europe/Lisbon", label: "Lisboa (Portugal continental)" },
  { value: "Atlantic/Azores", label: "Açores" },
  { value: "Atlantic/Madeira", label: "Madeira" },
  { value: "Europe/London", label: "Londres" },
  { value: "Europe/Madrid", label: "Madrid" },
  { value: "Europe/Paris", label: "Paris" },
  { value: "UTC", label: "UTC" },
];

const dashField =
  "w-full rounded-xl border border-[rgba(16,36,28,0.22)] bg-white px-3 py-2.5 text-sm text-[#122b22] outline-none ring-[#1f3d32]/15 placeholder:text-[#6b7a72] focus:border-[#1f3d32] focus:ring-2";

function ColorPicker({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <p className="mb-1.5 text-sm font-medium text-[#122b22]">{label}</p>
      <div className="flex items-center gap-2 rounded-xl border border-[rgba(31,61,50,0.14)] bg-white px-2 py-2">
        <input
          type="color"
          value={value}
          aria-label={label}
          onChange={(event) => onChange(event.target.value)}
          className="size-9 cursor-pointer overflow-hidden rounded-lg border-0 bg-transparent p-0"
        />
        <input
          className="min-w-0 flex-1 bg-transparent font-mono text-sm text-[#122b22] outline-none"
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
        <span
          className="size-6 shrink-0 rounded-md border border-[rgba(31,61,50,0.14)]"
          style={{ backgroundColor: value }}
          aria-hidden
        />
      </div>
      {hint ? <p className="mt-1.5 text-xs text-[#3d5246]">{hint}</p> : null}
    </div>
  );
}

function VenueField({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block text-sm">
      <span className="mb-1.5 block font-medium text-[#122b22]">{label}</span>
      {children}
      {hint ? <p className="mt-1.5 text-xs text-[#3d5246]">{hint}</p> : null}
    </label>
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

  const publicPath = `/m/${slug.trim().toLowerCase().replace(/\s+/g, "-") || "…"}`;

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
      <article
        className="dashboard-card overflow-hidden rounded-2xl"
        style={{ borderTop: `4px solid ${accentColor}` }}
      >
        <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="flex min-w-0 items-center gap-4">
            <EstablishmentLogo
              name={name || "Restaurante"}
              logoUrl={logoUrl}
              size="xl"
              rounded="xl"
              primaryColor={primaryColor}
            />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#3d5246]">Pré-visualização da ementa</p>
              <h2 className="display mt-1 truncate text-2xl text-[#122b22]">{name.trim() || "Nome do restaurante"}</h2>
              <p className="mt-1 truncate font-mono text-xs text-[#3d5246]">{publicPath}</p>
              {openingHours.trim() ? (
                <p className="mt-2 text-sm text-[#3d5246]">Horário: {openingHours.trim()}</p>
              ) : (
                <p className="mt-2 text-sm text-[#6b7a72]">Sem horário definido</p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:flex-col sm:items-end">
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-[#3d5246]">Principal</span>
              <span className="size-5 rounded-full border border-black/10" style={{ backgroundColor: primaryColor }} />
              <span className="text-[11px] text-[#3d5246]">Destaque</span>
              <span className="size-5 rounded-full border border-black/10" style={{ backgroundColor: accentColor }} />
            </div>
            <a
              href={publicPath}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[rgba(31,61,50,0.18)] bg-white px-3 py-2 text-sm font-semibold text-[#122b22] transition hover:bg-[#f5f0e6]"
            >
              Abrir ementa pública
              <ExternalLink className="size-3.5 opacity-60" aria-hidden />
            </a>
          </div>
        </div>
      </article>

      <div className="grid gap-4 lg:grid-cols-2">
        <article className="dashboard-card space-y-5 rounded-2xl p-5">
          <div>
            <h2 className="display text-xl text-[#122b22]">Identidade</h2>
            <p className="mt-1 text-sm text-[#3d5246]">Como o estabelecimento aparece na ementa e nos QR codes.</p>
          </div>

          <VenueField label="Nome público">
            <input
              className={dashField}
              value={name}
              required
              minLength={2}
              onChange={(event) => setName(event.target.value)}
            />
          </VenueField>

          <VenueField label="Endereço do menu" hint="Só letras minúsculas, números e hífens. Forma o link público /m/…">
            <div className="flex overflow-hidden rounded-xl border border-[rgba(16,36,28,0.22)] bg-white focus-within:border-[#1f3d32] focus-within:ring-2 focus-within:ring-[#1f3d32]/15">
              <span className="flex items-center border-r border-[rgba(16,36,28,0.12)] bg-[#faf7f2] px-3 font-mono text-xs text-[#3d5246]">
                /m/
              </span>
              <input
                className="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-sm text-[#122b22] outline-none"
                value={slug}
                required
                minLength={2}
                onChange={(event) => setSlug(event.target.value)}
              />
            </div>
          </VenueField>

          <ImageField variant="dashboard" label="Logótipo" kind="logo" value={logoUrl} onChange={setLogoUrl} />

          <div className="grid gap-4 sm:grid-cols-2">
            <ColorPicker
              label="Cor principal"
              hint="Cabeçalho, botões e texto de destaque."
              value={primaryColor}
              onChange={setPrimaryColor}
            />
            <ColorPicker
              label="Cor de destaque"
              hint="Faixa da ementa e acentos no QR."
              value={accentColor}
              onChange={setAccentColor}
            />
          </div>
        </article>

        <article className="dashboard-card space-y-5 rounded-2xl p-5">
          <div>
            <h2 className="display text-xl text-[#122b22]">Operações</h2>
            <p className="mt-1 text-sm text-[#3d5246]">Horário e fuso usados no menu público e nas categorias.</p>
          </div>

          <VenueField
            label="Horário"
            hint="Exibido no cabeçalho da ementa pública. Ex.: 12:00–23:00 ou Seg–Dom 12h–00h."
          >
            <input
              className={dashField}
              value={openingHours}
              maxLength={200}
              placeholder="12:00–23:00"
              onChange={(event) => setOpeningHours(event.target.value)}
            />
          </VenueField>

          <VenueField label="Fuso horário do menu">
            <select className={dashField} value={timezone} onChange={(event) => setTimezone(event.target.value)}>
              {TIMEZONES.map((zone) => (
                <option key={zone.value} value={zone.value}>
                  {zone.label}
                </option>
              ))}
            </select>
          </VenueField>

          <div className="rounded-xl border border-[rgba(31,61,50,0.12)] bg-[#faf7f2] p-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#3d5246]">O que o cliente vê</p>
            <ul className="mt-3 space-y-2 text-sm text-[#122b22]">
              <li className="flex gap-2">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[#1f3d32]" aria-hidden />
                Nome e logótipo no topo da ementa
              </li>
              <li className="flex gap-2">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full" style={{ backgroundColor: accentColor }} aria-hidden />
                Cores no menu, botões e códigos QR
              </li>
              <li className="flex gap-2">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[#3d5246]" aria-hidden />
                Horário sob o nome (quando preenchido)
              </li>
            </ul>
          </div>
        </article>
      </div>

      <div className="dashboard-card sticky bottom-3 z-10 flex flex-col gap-3 rounded-2xl border p-4 shadow-md sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs leading-relaxed text-[#3d5246]">
          Ao guardar, as alterações passam de imediato para a ementa pública e para os QR codes.
        </p>
        <button type="submit" className="dashboard-btn-forest w-full shrink-0 text-sm sm:w-auto" disabled={saving}>
          <SubmitLabel loading={saving} idle="Guardar estabelecimento" busy="A gravar…" />
        </button>
      </div>
    </form>
  );
}
