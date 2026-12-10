"use client";

import { FormEvent, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { Cable } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { notifyError, notifySuccess } from "@/lib/notify";
import { startImpersonation } from "@/lib/impersonate";
import { queryKeys } from "@/lib/query-keys";
import { homeFor, isRole, roleLabel, type Role } from "@/lib/roles";
import { parseSession, readSessionRaw, subscribeSession } from "@/lib/session";
import type { PlatformSnapshot } from "@/lib/types";
import { Field, controlClass } from "@/components/form-kit";
import { SubmitLabel } from "@/components/submit-label";
import { Button as UiButton } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { DataTable, DataTableToolbar } from "@/components/dashboard/data-table";
import { MenuAction, MenuDivider, RowMenu } from "@/components/dashboard/row-menu";
import { StatusBadge } from "@/components/dashboard/badge";
import { EmptyState } from "@/components/empty-state";

const filterInputClass =
  "h-8 rounded-lg border border-white/10 bg-[#0c1422] px-3 text-sm text-white outline-none ring-emerald-500/40 placeholder:text-slate-500 focus:ring-2";

type PlatformUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  restaurantId: string | null;
  createdAt: string;
  restaurant: { name: string; slug: string } | null;
};

type ConnectionRow = {
  restaurantId: string;
  name: string | null;
  slug: string | null;
  kitchen: number;
  publicClients: number;
  tableClients: number;
};

type AuditEntry = {
  id: string;
  action: string;
  targetType: string;
  targetId: string | null;
  payload: unknown;
  createdAt: string;
  actor: { id: string; name: string; email: string; role: Role } | null;
};

type PlatformSettings = {
  defaultTimezone: string;
  defaultCurrency: "EUR" | "USD" | "GBP";
  supportedLanguages: Array<"pt" | "en" | "es" | "fr">;
  monthlyPriceCents: number;
  updatedAt: string;
};

const ACTION_LABEL: Record<string, string> = {
  TENANT_CREATED: "Restaurante criado",
  TENANT_UPDATED: "Restaurante editado",
  TENANT_SUSPENDED: "Restaurante suspenso",
  TENANT_REACTIVATED: "Restaurante reativado",
  TENANT_ARCHIVED: "Restaurante arquivado",
  TENANT_RESTORED: "Restaurante restaurado",
  TENANT_DELETED: "Restaurante eliminado",
  OWNER_ATTACHED: "Gestor associado",
  ADMIN_ATTACHED: "Gestor associado",
  PLAN_OVERRIDE: "Plano alterado",
  USER_CREATED: "Conta criada",
  USER_UPDATED: "Conta editada",
  USER_DELETED: "Conta eliminada",
  USER_SUSPENDED: "Conta suspensa",
  USER_REACTIVATED: "Conta reativada",
  IMPERSONATION_STARTED: "Sessão de apoio iniciada",
  IMPERSONATION_ENDED: "Sessão de apoio terminada",
  SETTINGS_UPDATED: "Definições globais",
};

const TIMEZONES = ["Europe/Lisbon", "Atlantic/Azores", "Atlantic/Madeira", "Europe/London", "Europe/Madrid", "Europe/Paris", "UTC"];
const LANGUAGES = [
  { code: "pt", label: "Português" },
  { code: "en", label: "English" },
  { code: "es", label: "Español" },
  { code: "fr", label: "Français" },
] as const;

type UserDraft = {
  id?: string;
  name: string;
  email: string;
  password: string;
  role: Role;
  restaurantId: string;
  active: boolean;
};

const emptyUser = (): UserDraft => ({
  name: "",
  email: "",
  password: "",
  role: "KITCHEN",
  restaurantId: "",
  active: true,
});

export function PlatformUsers() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const raw = useSyncExternalStore(subscribeSession, () => readSessionRaw() ?? "", () => "");
  const selfId = parseSession(raw || null)?.user.id ?? null;
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [role, setRole] = useState("");
  const [draft, setDraft] = useState<UserDraft | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PlatformUser | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQ(q.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [q]);

  const usersQuery = useQuery({
    queryKey: queryKeys.platformUsers(debouncedQ, role),
    queryFn: () => {
      const params = new URLSearchParams();
      if (debouncedQ) params.set("q", debouncedQ);
      if (role) params.set("role", role);
      const suffix = params.size ? `?${params.toString()}` : "";
      return api<{ users: PlatformUser[] }>(`/api/platform/users${suffix}`);
    },
    placeholderData: keepPreviousData,
  });

  async function setActive(user: PlatformUser, active: boolean) {
    setBusyId(user.id);
    try {
      await api(`/api/platform/users/${user.id}`, { method: "PATCH", body: { active } });
      notifySuccess(active ? "Conta reativada." : "Conta suspensa.");
      await queryClient.invalidateQueries({ queryKey: ["platform-users"] });
    } catch (reason) {
      notifyError(reason instanceof ApiError ? reason.message : "Não foi possível alterar a conta.");
    } finally {
      setBusyId(null);
    }
  }

  async function enterAs(userId: string) {
    try {
      const account = await startImpersonation(userId);
      router.push(homeFor(account.role));
    } catch (reason) {
      notifyError(reason instanceof ApiError ? reason.message : "Não foi possível entrar nesta conta.");
    }
  }

  const restaurantsQuery = useQuery({
    queryKey: queryKeys.platform,
    queryFn: () => api<PlatformSnapshot>("/api/platform/tenants"),
    enabled: draft !== null,
  });
  const users = usersQuery.data?.users ?? [];
  const restaurants = restaurantsQuery.data?.restaurants ?? [];

  async function saveUser(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    setSaving(true);
    const restaurantId = draft.role === "SUPER_ADMIN" ? null : draft.restaurantId || null;
    try {
      if (draft.id) {
        await api(`/api/platform/users/${draft.id}`, {
          method: "PATCH",
          body: {
            name: draft.name.trim(),
            email: draft.email.trim(),
            role: draft.role,
            restaurantId,
            active: draft.active,
            ...(draft.password ? { password: draft.password } : {}),
          },
        });
        notifySuccess("Conta atualizada.");
      } else {
        await api("/api/platform/users", {
          method: "POST",
          body: {
            name: draft.name.trim(),
            email: draft.email.trim(),
            password: draft.password,
            role: draft.role,
            restaurantId,
            active: draft.active,
          },
        });
        notifySuccess("Conta criada.");
      }
      setDraft(null);
      await queryClient.invalidateQueries({ queryKey: ["platform-users"] });
    } catch (reason) {
      notifyError(reason instanceof ApiError ? reason.message : "Não foi possível gravar a conta.");
    } finally {
      setSaving(false);
    }
  }

  async function removeUser() {
    if (!pendingDelete) return;
    setBusyId(pendingDelete.id);
    try {
      await api(`/api/platform/users/${pendingDelete.id}`, { method: "DELETE" });
      setPendingDelete(null);
      notifySuccess("Conta eliminada.");
      await queryClient.invalidateQueries({ queryKey: ["platform-users"] });
    } catch (reason) {
      notifyError(reason instanceof ApiError ? reason.message : "Não foi possível eliminar a conta.");
    } finally {
      setBusyId(null);
    }
  }

  const tableRows = useMemo(
    () =>
      users.map((user) => ({
        id: user.id,
        cells: {
          conta: (
            <div>
              <p className="font-medium">{user.name}</p>
              <p className="text-xs text-slate-500">{user.email}</p>
            </div>
          ),
          papel: <span>{isRole(user.role) ? roleLabel(user.role) : user.role}</span>,
          restaurante: <span className="text-slate-300">{user.restaurant ? user.restaurant.name : "—"}</span>,
          estado: <StatusBadge tone={user.active ? "emerald" : "amber"}>{user.active ? "Ativa" : "Suspensa"}</StatusBadge>,
          acoes: (
            <div className="flex justify-end">
              <RowMenu busy={busyId === user.id}>
                <MenuAction
                  tone="slate"
                  disabled={busyId === user.id}
                  onClick={() =>
                    setDraft({
                      id: user.id,
                      name: user.name,
                      email: user.email,
                      password: "",
                      role: isRole(user.role) ? user.role : "ADMIN",
                      restaurantId: user.restaurantId ?? "",
                      active: user.active,
                    })
                  }
                >
                  Editar
                </MenuAction>
                {user.role === "SUPER_ADMIN" || !user.active ? null : (
                  <MenuAction tone="emerald" disabled={busyId === user.id} onClick={() => void enterAs(user.id)}>
                    Entrar como
                  </MenuAction>
                )}
                {user.role === "SUPER_ADMIN" ? null : (
                  <MenuAction
                    tone={user.active ? "amber" : "emerald"}
                    disabled={busyId === user.id}
                    onClick={() => void setActive(user, !user.active)}
                  >
                    {user.active ? "Suspender" : "Reativar"}
                  </MenuAction>
                )}
                {user.id === selfId ? null : (
                  <>
                    <MenuDivider />
                    <MenuAction tone="rose" disabled={busyId === user.id} onClick={() => setPendingDelete(user)}>
                      Eliminar
                    </MenuAction>
                  </>
                )}
              </RowMenu>
            </div>
          ),
        },
      })),
    [busyId, selfId, users],
  );

  return (
    <section className="space-y-4">
      <DataTableToolbar>
        <input
          value={q}
          onChange={(event) => setQ(event.target.value)}
          placeholder="Nome ou email"
          autoComplete="off"
          spellCheck={false}
          className={`${filterInputClass} w-56 shrink-0 sm:w-64`}
        />
        <select
          value={role}
          onChange={(event) => setRole(event.target.value)}
          aria-label="Filtrar por papel"
          className={`${filterInputClass} w-auto shrink-0`}
        >
          <option value="">Papel: todos</option>
          <option value="SUPER_ADMIN">Super Admin</option>
          <option value="ADMIN">Gestor</option>
          <option value="KITCHEN">Cozinha</option>
        </select>
        {usersQuery.isFetching && !usersQuery.isLoading ? (
          <span className="text-[11px] text-slate-500">A filtrar…</span>
        ) : null}
        <UiButton className="ml-auto shrink-0" size="sm" onClick={() => setDraft(emptyUser())}>
          Novo utilizador
        </UiButton>
      </DataTableToolbar>

      <DataTable
        columns={[
          { key: "conta", header: "Conta" },
          { key: "papel", header: "Papel" },
          { key: "restaurante", header: "Restaurante" },
          { key: "estado", header: "Estado" },
          { key: "acoes", header: "", align: "right", className: "w-12" },
        ]}
        rows={tableRows}
        loading={usersQuery.isLoading}
        emptyTitle="Nenhuma conta com este filtro"
        emptyDescription="Ajusta a pesquisa ou cria um novo utilizador da plataforma."
        emptyAction={
          <UiButton size="sm" onClick={() => setDraft(emptyUser())}>
            Novo utilizador
          </UiButton>
        }
      />

      <Sheet open={draft !== null} onOpenChange={(open) => { if (!open) setDraft(null); }}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
          {draft ? (
            <form onSubmit={(event) => void saveUser(event)} className="flex h-full flex-col">
              <SheetHeader>
                <SheetTitle>{draft.id ? "Editar conta" : "Nova conta"}</SheetTitle>
                <SheetDescription>Contas da plataforma, à parte da equipa de cada restaurante.</SheetDescription>
              </SheetHeader>
              <div className="flex flex-1 flex-col gap-4 px-4">
                <Field label="Nome">
                  <input
                    className={controlClass}
                    value={draft.name}
                    required
                    minLength={2}
                    onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                  />
                </Field>
                <Field label="Email">
                  <input
                    className={controlClass}
                    type="email"
                    value={draft.email}
                    required
                    onChange={(event) => setDraft({ ...draft, email: event.target.value })}
                  />
                </Field>
                <Field label={draft.id ? "Nova palavra-passe" : "Palavra-passe"}>
                  <input
                    className={controlClass}
                    type="password"
                    value={draft.password}
                    required={!draft.id}
                    minLength={draft.id ? undefined : 10}
                    autoComplete="new-password"
                    placeholder={draft.id ? "Em branco mantém a atual" : "10 caracteres, com letra e número"}
                    onChange={(event) => setDraft({ ...draft, password: event.target.value })}
                  />
                </Field>
                <Field label="Papel">
                  <select
                    className={controlClass}
                    value={draft.role}
                    onChange={(event) => {
                      const next = event.target.value;
                      if (!isRole(next)) return;
                      setDraft({ ...draft, role: next, restaurantId: next === "SUPER_ADMIN" ? "" : draft.restaurantId });
                    }}
                  >
                    <option value="KITCHEN">Cozinha</option>
                    <option value="ADMIN">Gestor</option>
                    <option value="SUPER_ADMIN">Super Admin</option>
                  </select>
                </Field>
                {draft.role === "SUPER_ADMIN" ? (
                  <p className="text-sm text-slate-400">Um super-admin não fica ligado a um restaurante.</p>
                ) : (
                  <Field label="Restaurante">
                    <select
                      className={controlClass}
                      value={draft.restaurantId}
                      onChange={(event) => setDraft({ ...draft, restaurantId: event.target.value })}
                    >
                      <option value="">Sem restaurante</option>
                      {restaurants.map((restaurant) => (
                        <option key={restaurant.id} value={restaurant.id}>
                          {restaurant.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                )}
                <label className="flex items-center gap-2 text-sm text-slate-300">
                  <input type="checkbox" checked={draft.active} onChange={(event) => setDraft({ ...draft, active: event.target.checked })} />
                  Conta ativa
                </label>
              </div>
              <SheetFooter>
                <UiButton type="button" variant="outline" onClick={() => setDraft(null)}>
                  Cancelar
                </UiButton>
                <UiButton type="submit" disabled={saving}>
                  <SubmitLabel loading={saving} idle="Guardar" busy="A gravar…" />
                </UiButton>
              </SheetFooter>
            </form>
          ) : null}
        </SheetContent>
      </Sheet>

      <Dialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
      >
        <DialogContent className="sm:max-w-md" showCloseButton={false}>
          {pendingDelete ? (
            <>
              <DialogHeader>
                <DialogTitle>Eliminar {pendingDelete.name}</DialogTitle>
                <DialogDescription>
                  A conta {pendingDelete.email} deixa de conseguir entrar. O histórico de auditoria mantém-se.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <UiButton type="button" variant="outline" onClick={() => setPendingDelete(null)}>
                  Cancelar
                </UiButton>
                <UiButton
                  type="button"
                  variant="destructive"
                  disabled={busyId === pendingDelete.id}
                  onClick={() => void removeUser()}
                >
                  <SubmitLabel loading={busyId === pendingDelete.id} idle="Eliminar" busy="A eliminar…" />
                </UiButton>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </section>
  );
}

export function PlatformConnections() {
  const connectionsQuery = useQuery({
    queryKey: queryKeys.platformConnections,
    queryFn: () => api<{ totals: ConnectionRow; connections: ConnectionRow[] }>("/api/platform/connections"),
    refetchInterval: 5000,
  });
  const totals = connectionsQuery.data?.totals;
  const rows = connectionsQuery.data?.connections ?? [];

  const tableRows = useMemo(
    () =>
      rows.map((row) => ({
        id: row.restaurantId,
        cells: {
          restaurant: (
            <div>
              <p className="font-medium">{row.name ?? "Restaurante desconhecido"}</p>
              <p className="text-xs text-slate-500">{row.slug ? `/m/${row.slug}` : row.restaurantId}</p>
            </div>
          ),
          kitchen: row.kitchen,
          public: row.publicClients,
          tables: row.tableClients,
        },
      })),
    [rows],
  );

  return (
    <section className="space-y-4">
      <p className="text-sm text-slate-400">
        Sockets desta instância da API.
        {totals ? ` Cozinha ${totals.kitchen} · menu ${totals.publicClients} · mesas ${totals.tableClients}.` : ""}
      </p>
      <DataTable
        columns={[
          { key: "restaurant", header: "Restaurante" },
          { key: "kitchen", header: "Cozinha" },
          { key: "public", header: "Menu público" },
          { key: "tables", header: "Mesas" },
        ]}
        rows={tableRows}
        loading={connectionsQuery.isPending}
        emptyTitle="Nenhuma ligação aberta"
        emptyDescription="Quando houver clientes ligados à cozinha, menu ou mesas, aparecem aqui."
      />
    </section>
  );
}

export function PlatformAudit() {
  const auditQuery = useQuery({
    queryKey: queryKeys.platformAudit,
    queryFn: () => api<{ entries: AuditEntry[] }>("/api/platform/audit"),
  });
  const entries = auditQuery.data?.entries ?? [];

  const tableRows = useMemo(
    () =>
      entries.map((entry) => ({
        id: entry.id,
        cells: {
          when: <span className="text-slate-400">{new Date(entry.createdAt).toLocaleString("pt-PT")}</span>,
          action: (
            <div>
              <p>{ACTION_LABEL[entry.action] ?? entry.action}</p>
              <p className="max-w-xs truncate text-xs text-slate-500">{entry.payload ? JSON.stringify(entry.payload) : ""}</p>
            </div>
          ),
          who: (
            <div>
              <p>{entry.actor?.name ?? "Conta removida"}</p>
              <p className="text-xs text-slate-500">{entry.actor?.email ?? "—"}</p>
            </div>
          ),
          target: (
            <span className="text-slate-400">
              {entry.targetType}
              {entry.targetId ? <span className="block text-xs">{entry.targetId}</span> : null}
            </span>
          ),
        },
      })),
    [entries],
  );

  return (
    <section>
      <DataTable
        columns={[
          { key: "when", header: "Quando" },
          { key: "action", header: "Ação" },
          { key: "who", header: "Quem" },
          { key: "target", header: "Alvo" },
        ]}
        rows={tableRows}
        loading={auditQuery.isPending}
        emptyTitle="Ainda não há ações registadas"
        emptyDescription="Ações sensíveis de super-admin aparecem neste registo."
        pageSize={12}
      />
    </section>
  );
}

export function PlatformSettings() {
  const settingsQuery = useQuery({
    queryKey: queryKeys.platformSettings,
    queryFn: () => api<PlatformSettings>("/api/platform/settings"),
  });
  if (settingsQuery.isPending) {
    return (
      <section className="max-w-xl space-y-4 rounded-xl border border-white/10 bg-[#0c121c] p-4">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-20 w-full" />
      </section>
    );
  }
  if (!settingsQuery.data) {
    return (
      <EmptyState
        icon={Cable}
        title="Não foi possível ler as definições"
        description="Tenta novamente em instantes."
      />
    );
  }
  return <SettingsForm key={settingsQuery.data.updatedAt} settings={settingsQuery.data} />;
}

function SettingsForm({ settings }: { settings: PlatformSettings }) {
  const queryClient = useQueryClient();
  const [timezone, setTimezone] = useState(settings.defaultTimezone);
  const [currency, setCurrency] = useState(settings.defaultCurrency);
  const [languages, setLanguages] = useState(settings.supportedLanguages);
  const [monthlyPrice, setMonthlyPrice] = useState((settings.monthlyPriceCents / 100).toFixed(2));
  const [saving, setSaving] = useState(false);

  function toggleLanguage(code: PlatformSettings["supportedLanguages"][number]) {
    setLanguages((current) => {
      if (current.includes(code)) return current.length === 1 ? current : current.filter((item) => item !== code);
      return [...current, code];
    });
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    const cents = Math.round(Number(monthlyPrice.replace(",", ".")) * 100);
    if (!Number.isInteger(cents) || cents < 100 || cents > 100_000) {
      notifyError("O preço mensal tem de ficar entre 1,00 e 1.000,00.");
      setSaving(false);
      return;
    }
    try {
      await api("/api/platform/settings", {
        method: "PATCH",
        body: { defaultTimezone: timezone, defaultCurrency: currency, supportedLanguages: languages, monthlyPriceCents: cents },
      });
      notifySuccess("Definições gravadas.");
      await queryClient.invalidateQueries({ queryKey: queryKeys.platformSettings });
      await queryClient.invalidateQueries({ queryKey: queryKeys.platform });
      await queryClient.invalidateQueries({ queryKey: queryKeys.platformAudit });
    } catch (reason) {
      notifyError(reason instanceof ApiError ? reason.message : "Não foi possível gravar as definições.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={(event) => void onSubmit(event)} className="max-w-xl space-y-4 rounded-xl border border-white/10 bg-[#0c121c] p-4">
      <p className="text-sm text-slate-400">
        O fuso horário passa a ser o dos restaurantes criados daqui para a frente. O preço mensal vale para os próximos checkouts. Quem já subscreveu mantém o valor aceite no Stripe.
      </p>
      <Field label="Preço mensal">
        <input
          className={controlClass}
          inputMode="decimal"
          value={monthlyPrice}
          onChange={(event) => setMonthlyPrice(event.target.value)}
        />
      </Field>
      <Field label="Fuso horário predefinido">
        <select className={controlClass} value={timezone} onChange={(event) => setTimezone(event.target.value)}>
          {TIMEZONES.includes(timezone) ? null : <option value={timezone}>{timezone}</option>}
          {TIMEZONES.map((zone) => (
            <option key={zone} value={zone}>
              {zone}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Moeda">
        <select
          className={controlClass}
          value={currency}
          onChange={(event) => setCurrency(event.target.value as PlatformSettings["defaultCurrency"])}
        >
          <option value="EUR">EUR</option>
          <option value="USD">USD</option>
          <option value="GBP">GBP</option>
        </select>
      </Field>
      <fieldset>
        <legend className="mb-2 text-sm text-slate-300">Línguas suportadas</legend>
        <div className="flex flex-wrap gap-3">
          {LANGUAGES.map((language) => (
            <label key={language.code} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={languages.includes(language.code)} onChange={() => toggleLanguage(language.code)} />
              {language.label}
            </label>
          ))}
        </div>
      </fieldset>
      <UiButton type="submit" disabled={saving}>
        <SubmitLabel loading={saving} idle="Guardar definições" busy="A gravar…" />
      </UiButton>
    </form>
  );
}
