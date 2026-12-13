"use client";

import { FormEvent, useCallback, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, Euro, Plus, Radio, ScrollText, Search, Settings2, Shield, Store, UserPlus, Users, type LucideIcon } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { useErrorToast } from "@/lib/toast";
import { notifyError, notifySuccess } from "@/lib/notify";
import { startImpersonation } from "@/lib/impersonate";
import { queryKeys } from "@/lib/query-keys";
import { homeFor } from "@/lib/roles";
import { planLabel, type PlatformSnapshot } from "@/lib/types";
import { PlatformAudit, PlatformConnections, PlatformSettings, PlatformUsers } from "@/components/platform-sections";
import { ImageField } from "@/components/image-field";
import { SubmitLabel } from "@/components/submit-label";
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
import { money } from "@/lib/format";
import { DashboardShell } from "@/components/dashboard/shell";
import { KpiCard } from "@/components/dashboard/kpi-card";
import { StatusBadge } from "@/components/dashboard/badge";
import { DataTable, DataTableToolbar, FilterChip } from "@/components/dashboard/data-table";
import { MenuAction, MenuDivider, RowMenu } from "@/components/dashboard/row-menu";

type StatusFilter = "all" | "active" | "suspended" | "archived";
type PanelTab = "restaurants" | "users" | "connections" | "audit" | "settings";
type PlanCode = "ESSENCIAL" | "PROFISSIONAL" | "REDE";
type SubscriptionStatus = "NONE" | "INCOMPLETE" | "ACTIVE" | "PAST_DUE" | "CANCELED";
type TenantDraft = {
  id?: string;
  name: string;
  slug: string;
  logoUrl: string;
  adminName: string;
  adminEmail: string;
  purpose: "create" | "edit" | "admin";
};
type AccessDraft = {
  id: string;
  name: string;
  plan: PlanCode;
  subscriptionStatus: SubscriptionStatus;
  planLocked: boolean;
  maxTables: string;
  sharedCartEnabled: boolean;
  smartCategoriesEnabled: boolean;
};

const SUBSCRIPTION_LABEL = {
  NONE: "Sem subscriÃ§Ã£o",
  INCOMPLETE: "Por concluir",
  ACTIVE: "Ativa",
  PAST_DUE: "Em atraso",
  CANCELED: "Cancelada",
} as const;

const NAV: { id: PanelTab; label: string; description: string; icon: LucideIcon }[] = [
  { id: "restaurants", label: "Restaurantes", description: "Tenants, subscriÃ§Ã£o e estado de cada estabelecimento.", icon: Store },
  { id: "users", label: "Utilizadores", description: "Contas da plataforma, Ã  parte de cada restaurante.", icon: Users },
  { id: "connections", label: "LigaÃ§Ãµes", description: "Cozinha, menu pÃºblico e mesas com o socket aberto.", icon: Radio },
  { id: "audit", label: "Auditoria", description: "AÃ§Ãµes sensÃ­veis feitas por um super-admin.", icon: ScrollText },
  { id: "settings", label: "DefiniÃ§Ãµes", description: "Fuso horÃ¡rio, moeda e lÃ­nguas predefinidas.", icon: Settings2 },
];

const STATUS_FILTERS: { id: StatusFilter; label: string }[] = [
  { id: "all", label: "Todos" },
  { id: "active", label: "Ativos" },
  { id: "suspended", label: "Suspensos" },
  { id: "archived", label: "Arquivados" },
];

function slugify(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function countLabel(count: number, singular: string, plural: string) {
  return `${count} ${count === 1 ? singular : plural}`;
}

function useClientReady() {
  return useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  );
}

function accountBadge(suspended: boolean, archived: boolean) {
  if (archived) return { label: "Arquivado", tone: "slate" as const };
  if (suspended) return { label: "Suspenso", tone: "amber" as const };
  return { label: "Ativo", tone: "emerald" as const };
}

type GestorOption = {
  id: string;
  name: string;
  email: string;
  restaurant: { name: string; slug: string } | null;
};

const dashField =
  "w-full rounded-xl border border-[rgba(16,36,28,0.22)] bg-white px-3 py-2.5 text-sm text-[#122b22] outline-none transition placeholder:text-[#6b7a72] focus:border-[#1f3d32] focus:ring-2 focus:ring-[#1f3d32]/15";

const dangerButtonClass =
  "inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-rose-700 px-4 text-sm font-semibold text-white transition hover:bg-rose-800 disabled:cursor-not-allowed disabled:opacity-45";

function DrawerField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.06em] text-[#3d5246]">{label}</span>
      {children}
    </label>
  );
}

function GestorPicker({
  name,
  email,
  users,
  loading,
  onName,
  onEmail,
  onPick,
}: {
  name: string;
  email: string;
  users: GestorOption[];
  loading: boolean;
  onName: (value: string) => void;
  onEmail: (value: string) => void;
  onPick: (user: GestorOption) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const needle = name.trim().toLowerCase();
  const matches = users.filter((user) => {
    if (!needle) return true;
    return user.name.toLowerCase().includes(needle) || user.email.toLowerCase().includes(needle);
  });
  const chosen = users.find((user) => user.name === name && user.email === email);

  return (
    <>
      <DrawerField label="Nome do gestor">
        <div className="relative" ref={rootRef}>
          <input
            className={dashField}
            value={name}
            required
            minLength={2}
            autoComplete="off"
            placeholder={loading ? "A ler os gestoresâ€¦" : "Nome de um gestor"}
            onFocus={() => setOpen(true)}
            onBlur={() => {
              window.setTimeout(() => {
                const active = document.activeElement;
                if (active && rootRef.current?.contains(active)) return;
                setOpen(false);
              }, 150);
            }}
            onChange={(event) => {
              onName(event.target.value);
              setOpen(true);
            }}
          />
          {open ? (
            <ul className="absolute z-10 mt-1 max-h-52 w-full overflow-y-auto rounded-xl border border-[rgba(31,61,50,0.16)] bg-white py-1 text-[#122b22] shadow-lg">
              {matches.length === 0 ? (
                <li className="px-3 py-2 text-sm text-[#6b7a72]">{loading ? "A ler os gestoresâ€¦" : "Nenhum gestor com este nome. Podes escrever um email novo."}</li>
              ) : (
                matches.map((user) => (
                  <li key={user.id}>
                    <button
                      type="button"
                      className="flex w-full flex-col px-3 py-2 text-left text-sm text-[#122b22] transition hover:bg-[#faf7f2]"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => {
                        onPick(user);
                        setOpen(false);
                      }}
                    >
                      <span className="font-medium">{user.name}</span>
                      <span className="text-xs text-[#3d5246]">
                        {user.email}
                        {user.restaurant ? ` Â· ${user.restaurant.name}` : " Â· sem restaurante"}
                      </span>
                    </button>
                  </li>
                ))
              )}
            </ul>
          ) : null}
        </div>
      </DrawerField>
      <DrawerField label="Email do gestor">
        <input
          className={`${dashField} ${chosen ? "cursor-not-allowed bg-[#faf7f2]! text-[#3d5246]!" : ""}`}
          type="email"
          value={email}
          required
          readOnly={Boolean(chosen)}
          onChange={(event) => onEmail(event.target.value)}
        />
      </DrawerField>
    </>
  );
}

export function SuperAdminPanel() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const platformQuery = useQuery({
    queryKey: queryKeys.platform,
    queryFn: () => api<PlatformSnapshot>("/api/platform/tenants"),
  });
  const healthQuery = useQuery({
    queryKey: queryKeys.health,
    queryFn: async () => {
      const response = await fetch("/api/health", { cache: "no-store" });
      if (!response.ok) throw new Error("down");
      return "ok" as const;
    },
    retry: false,
    refetchInterval: 30_000,
  });
  const snapshot = platformQuery.data ?? null;
  const health = healthQuery.isPending ? "loading" : healthQuery.isError ? "down" : "ok";
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [tab, setTab] = useState<PanelTab>("restaurants");
  const [draft, setDraft] = useState<TenantDraft | null>(null);
  const gestoresQuery = useQuery({
    queryKey: queryKeys.platformUsers("", "ADMIN"),
    queryFn: () => api<{ users: GestorOption[] }>("/api/platform/users?role=ADMIN"),
    enabled: draft?.purpose === "admin" || draft?.purpose === "create",
  });
  const [access, setAccess] = useState<AccessDraft | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{ id: string; name: string; slug: string } | null>(null);
  const [pendingArchive, setPendingArchive] = useState<{ id: string; name: string; archived: boolean } | null>(null);
  const [deletePhrase, setDeletePhrase] = useState("");
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const loadError =
    platformQuery.error instanceof ApiError
      ? platformQuery.error.message
      : platformQuery.error
        ? "NÃ£o foi possÃ­vel ler a plataforma."
        : null;
  useErrorToast(loadError);

  const refresh = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.platform });
  }, [queryClient]);

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return (snapshot?.restaurants ?? []).filter((restaurant) => {
      if (status === "active" && (restaurant.suspended || restaurant.archivedAt)) return false;
      if (status === "suspended" && (restaurant.archivedAt || !restaurant.suspended)) return false;
      if (status === "archived" && !restaurant.archivedAt) return false;
      if (!needle) return true;
      const adminEmail = restaurant.admin?.email.toLowerCase() ?? "";
      return (
        restaurant.name.toLowerCase().includes(needle) ||
        restaurant.slug.toLowerCase().includes(needle) ||
        adminEmail.includes(needle)
      );
    });
  }, [query, snapshot, status]);

  const toggle = useCallback(
    async (id: string, suspended: boolean) => {
      setBusyId(id);
      queryClient.setQueryData<PlatformSnapshot>(queryKeys.platform, (current) =>
        current
          ? {
              ...current,
              restaurants: current.restaurants.map((restaurant) =>
                restaurant.id === id ? { ...restaurant, suspended } : restaurant,
              ),
              metrics: recount(current, id, suspended),
            }
          : current,
      );
      try {
        await api(`/api/restaurants/${id}/suspension`, { method: "PATCH", body: { suspended } });
        notifySuccess(suspended ? "Conta suspensa." : "Conta reativada.");
      } catch (reason) {
        notifyError(reason instanceof ApiError ? reason.message : "NÃ£o foi possÃ­vel alterar o estado.");
        await refresh();
      } finally {
        setBusyId(null);
      }
    },
    [queryClient, refresh],
  );

  async function saveTenant(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    setSaving(true);
    try {
      const logoUrl = draft.logoUrl.trim();
      if (draft.purpose === "create" && logoUrl && !/^https?:\/\//.test(logoUrl)) {
        notifyError("O logÃ³tipo tem de ser um URL http ou https.");
        setSaving(false);
        return;
      }
      const identity = { name: draft.name.trim(), slug: draft.slug.trim() };
      if (draft.purpose === "admin" && draft.id) {
        await api(`/api/restaurants/${draft.id}/admin`, {
          body: { name: draft.adminName.trim(), email: draft.adminEmail.trim() },
        });
        notifySuccess("Gestor associado.");
      } else if (draft.purpose === "edit" && draft.id) {
        await api(`/api/restaurants/${draft.id}`, { method: "PATCH", body: identity });
        notifySuccess("Restaurante atualizado.");
      } else {
        await api("/api/restaurants", {
          body: {
            ...identity,
            logoUrl: logoUrl || undefined,
            admin: { name: draft.adminName.trim(), email: draft.adminEmail.trim() },
          },
        });
        notifySuccess("Restaurante criado.");
      }
      setDraft(null);
      await refresh();
    } catch (reason) {
      notifyError(reason instanceof ApiError ? reason.message : "NÃ£o foi possÃ­vel gravar o restaurante.");
    } finally {
      setSaving(false);
    }
  }

  async function saveAccess(event: FormEvent) {
    event.preventDefault();
    if (!access) return;
    const maxTables = access.maxTables.trim();
    const parsedLimit = maxTables === "" ? null : Number(maxTables);
    if (parsedLimit !== null && (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 500)) {
      notifyError("O mÃ¡ximo de mesas tem de ficar vazio ou entre 1 e 500.");
      return;
    }
    setSaving(true);
    try {
      await api(`/api/platform/restaurants/${access.id}/access`, {
        method: "PATCH",
        body: {
          plan: "ESSENCIAL",
          subscriptionStatus: access.subscriptionStatus,
          planLocked: access.planLocked,
          maxTables: parsedLimit,
          sharedCartEnabled: access.sharedCartEnabled,
          smartCategoriesEnabled: access.smartCategoriesEnabled,
        },
      });
      setAccess(null);
      notifySuccess("SubscriÃ§Ã£o atualizada.");
      await refresh();
    } catch (reason) {
      notifyError(reason instanceof ApiError ? reason.message : "NÃ£o foi possÃ­vel atualizar o plano.");
    } finally {
      setSaving(false);
    }
  }

  const enterAs = useCallback(
    async (userId: string) => {
      try {
        const account = await startImpersonation(userId);
        router.push(homeFor(account.role));
      } catch (reason) {
        notifyError(reason instanceof ApiError ? reason.message : "NÃ£o foi possÃ­vel entrar nesta conta.");
      }
    },
    [router],
  );

  async function confirmArchive() {
    if (!pendingArchive) return;
    const { id, archived } = pendingArchive;
    setBusyId(id);
    try {
      await api(`/api/restaurants/${id}/archive`, { method: "PATCH", body: { archived } });
      setPendingArchive(null);
      notifySuccess(archived ? "Restaurante arquivado." : "Restaurante restaurado.");
      await refresh();
    } catch (reason) {
      notifyError(reason instanceof ApiError ? reason.message : "NÃ£o foi possÃ­vel arquivar o restaurante.");
    } finally {
      setBusyId(null);
    }
  }

  async function removeTenant(id: string) {
    setBusyId(id);
    try {
      await api(`/api/restaurants/${id}`, { method: "DELETE" });
      setPendingDelete(null);
      setDeletePhrase("");
      notifySuccess("Restaurante eliminado.");
      await refresh();
    } catch (reason) {
      const missing = reason instanceof ApiError && reason.status === 404;
      if (missing) {
        setPendingDelete(null);
        setDeletePhrase("");
        await refresh();
        return;
      }
      notifyError(reason instanceof ApiError ? reason.message : "NÃ£o foi possÃ­vel eliminar o restaurante.");
    } finally {
      setBusyId(null);
    }
  }

  const metrics = snapshot?.metrics;
  const section = NAV.find((item) => item.id === tab) ?? NAV[0];
  const clientReady = useClientReady();
  const healthLabel = !clientReady || health === "loading" ? "A verificar a API" : health === "ok" ? "API operacional" : "API indisponÃ­vel";
  const typedDelete = deletePhrase.trim().toLowerCase();
  const deleteReady = pendingDelete
    ? typedDelete === pendingDelete.name.trim().toLowerCase() || typedDelete === pendingDelete.slug.trim().toLowerCase()
    : false;
  const monthStart = useMemo(() => {
    const date = new Date();
    date.setDate(1);
    date.setHours(0, 0, 0, 0);
    return date.getTime();
  }, []);
  const newThisMonth = useMemo(
    () => (snapshot?.restaurants ?? []).filter((restaurant) => new Date(restaurant.createdAt).getTime() >= monthStart).length,
    [monthStart, snapshot],
  );
  const tableRows = useMemo(
    () =>
      rows.map((restaurant) => {
        const account = accountBadge(restaurant.suspended, Boolean(restaurant.archivedAt));
        const subscriptionTone =
          restaurant.subscriptionStatus === "ACTIVE"
            ? "emerald"
            : restaurant.subscriptionStatus === "PAST_DUE"
              ? "amber"
              : restaurant.subscriptionStatus === "CANCELED"
                ? "rose"
                : restaurant.subscriptionStatus === "INCOMPLETE"
                  ? "sky"
                  : "slate";
        return {
          id: restaurant.id,
          cells: {
            restaurant: (
              <div className="min-w-44">
                <p className="text-sm font-semibold text-(--ink)">{restaurant.name}</p>
                <p className="font-mono text-[11px] text-(--ink-soft)">/m/{restaurant.slug}</p>
              </div>
            ),
            gestor: (
              <div className="min-w-36">
                <p className="text-sm font-medium text-(--ink)">{restaurant.admin?.name ?? "Sem gestor"}</p>
                <p className="truncate text-[11px] text-(--ink-soft)">{restaurant.admin?.email ?? "â€”"}</p>
              </div>
            ),
            subscricao: (
              <div className="space-y-1">
                <p className="text-sm font-medium text-(--ink)">{planLabel(restaurant.plan)}</p>
                <div className="flex flex-wrap items-center gap-1.5">
                  <StatusBadge tone={subscriptionTone}>{SUBSCRIPTION_LABEL[restaurant.subscriptionStatus]}</StatusBadge>
                  {restaurant.subscriptionStatus === "ACTIVE" && restaurant.planLocked ? (
                    <span className="text-[11px] text-(--ink-soft)">Plano fixo</span>
                  ) : null}
                </div>
              </div>
            ),
            estado: <StatusBadge tone={account.tone}>{account.label}</StatusBadge>,
            atividade: (
              <p className="tabular-nums text-xs text-(--ink-soft)">
                {countLabel(restaurant._count.orders, "pedido", "pedidos")} Â·{" "}
                {countLabel(restaurant._count.tables, "mesa", "mesas")}
              </p>
            ),
            acoes: (
              <div className="flex justify-end">
                <RowMenu variant="dashboard" busy={busyId === restaurant.id}>
                  <MenuAction
                    variant="dashboard"
                    tone="sky"
                    disabled={busyId === restaurant.id}
                    onClick={() =>
                      setAccess({
                        id: restaurant.id,
                        name: restaurant.name,
                        plan: restaurant.plan,
                        subscriptionStatus: restaurant.subscriptionStatus,
                        planLocked: restaurant.planLocked,
                        maxTables: restaurant.maxTables == null ? "" : String(restaurant.maxTables),
                        sharedCartEnabled: restaurant.sharedCartEnabled,
                        smartCategoriesEnabled: restaurant.smartCategoriesEnabled,
                      })
                    }
                  >
                    Gerir acesso
                  </MenuAction>
                  <MenuAction
                    variant="dashboard"
                    tone="slate"
                    disabled={busyId === restaurant.id}
                    onClick={() =>
                      setDraft({
                        id: restaurant.id,
                        name: restaurant.name,
                        slug: restaurant.slug,
                        logoUrl: "",
                        adminName: "",
                        adminEmail: "",
                        purpose: "edit",
                      })
                    }
                  >
                    Editar
                  </MenuAction>
                  {restaurant.admin ? (
                    <MenuAction
                      variant="dashboard"
                      tone="emerald"
                      disabled={busyId === restaurant.id}
                      onClick={() => {
                        if (restaurant.admin) void enterAs(restaurant.admin.id);
                      }}
                    >
                      Entrar como gestor
                    </MenuAction>
                  ) : (
                    <MenuAction
                      variant="dashboard"
                      tone="emerald"
                      disabled={busyId === restaurant.id}
                      onClick={() =>
                        setDraft({
                          id: restaurant.id,
                          name: restaurant.name,
                          slug: restaurant.slug,
                          logoUrl: "",
                          adminName: "",
                          adminEmail: "",
                          purpose: "admin",
                        })
                      }
                    >
                      Associar gestor
                    </MenuAction>
                  )}
                  <MenuDivider variant="dashboard" />
                  {restaurant.archivedAt ? (
                    <MenuAction
                      variant="dashboard"
                      tone="sky"
                      disabled={busyId === restaurant.id}
                      onClick={() => setPendingArchive({ id: restaurant.id, name: restaurant.name, archived: false })}
                    >
                      Restaurar
                    </MenuAction>
                  ) : (
                    <>
                      <MenuAction
                        variant="dashboard"
                        tone={restaurant.suspended ? "emerald" : "amber"}
                        disabled={busyId === restaurant.id}
                        onClick={() => void toggle(restaurant.id, !restaurant.suspended)}
                      >
                        {restaurant.suspended ? "Reativar conta" : "Suspender conta"}
                      </MenuAction>
                      <MenuAction
                        variant="dashboard"
                        tone="violet"
                        disabled={busyId === restaurant.id}
                        onClick={() => setPendingArchive({ id: restaurant.id, name: restaurant.name, archived: true })}
                      >
                        Arquivar
                      </MenuAction>
                    </>
                  )}
                  <MenuAction
                    variant="dashboard"
                    tone="rose"
                    disabled={busyId === restaurant.id}
                    onClick={() => {
                      setDeletePhrase("");
                      setPendingDelete({ id: restaurant.id, name: restaurant.name, slug: restaurant.slug });
                    }}
                  >
                    Eliminar
                  </MenuAction>
                </RowMenu>
              </div>
            ),
          },
        };
      }),
    [busyId, enterAs, rows, toggle],
  );

  return (
    <>
      <DashboardShell
        brand="QR Menu"
        brandBadge="Super-Admin"
        brandIcon={<Shield className="size-4" />}
        items={NAV.map((item) => {
          const Icon = item.icon;
          return { id: item.id, label: item.label, description: item.description, icon: <Icon className="size-4" /> };
        })}
        activeId={tab}
        onNavigate={(id) => setTab(id as PanelTab)}
        breadcrumbs={["Super-Admin", section.label]}
        title={section.label}
        description={section.description}
        footer={
          <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/6 px-2.5 py-2 text-xs text-[#faf7f2]/80">
            <Activity className={`size-3.5 shrink-0 ${health === "ok" ? "text-emerald-300" : "text-amber-300"}`} />
            <span className="truncate">{healthLabel}</span>
          </div>
        }
        actions={
          tab === "restaurants" ? (
            <button
              type="button"
              className="dashboard-btn-forest text-sm"
              onClick={() => setDraft({ name: "", slug: "", logoUrl: "", adminName: "", adminEmail: "", purpose: "create" })}
            >
              <Plus className="size-4" aria-hidden />
              Novo restaurante
            </button>
          ) : null
        }
      >
        {tab === "restaurants" ? (
          <div className="space-y-4">
            <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              <KpiCard
                loading={platformQuery.isPending}
                icon={<Euro className="size-4" />}
                label="MRR"
                value={metrics ? money(metrics.mrr) : "â€”"}
                trend={{ label: `${metrics?.ordersToday ?? 0} pedidos hoje`, tone: "flat" }}
                emphasis
              />
              <KpiCard
                loading={platformQuery.isPending}
                icon={<Store className="size-4" />}
                label="Restaurantes ativos"
                value={metrics ? String(metrics.activeRestaurants) : "â€”"}
                trend={{
                  label: metrics ? `${metrics.suspendedRestaurants} suspensos` : "â€”",
                  tone: "flat",
                }}
              />
              <KpiCard
                loading={platformQuery.isPending}
                icon={<UserPlus className="size-4" />}
                label="Novos registos"
                value={String(newThisMonth)}
                trend={{ label: "Este mÃªs", tone: newThisMonth > 0 ? "up" : "flat" }}
              />
            </section>

            <section className="space-y-3">
              <DataTableToolbar>
                <div className="relative w-full sm:w-72">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-(--ink-soft)"
                    aria-hidden
                  />
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Nome, slug ou email do gestor"
                    autoComplete="off"
                    spellCheck={false}
                    className="dashboard-menu-field h-9 w-full rounded-xl pr-3 pl-9 text-sm"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {STATUS_FILTERS.map((filter) => (
                    <FilterChip key={filter.id} active={status === filter.id} onClick={() => setStatus(filter.id)}>
                      {filter.label}
                    </FilterChip>
                  ))}
                </div>
              </DataTableToolbar>
              <DataTable
                columns={[
                  { key: "restaurant", header: "Restaurante" },
                  { key: "gestor", header: "Gestor" },
                  { key: "subscricao", header: "SubscriÃ§Ã£o" },
                  { key: "estado", header: "Estado" },
                  { key: "atividade", header: "Atividade" },
                  { key: "acoes", header: "", align: "right", className: "w-12" },
                ]}
                rows={tableRows}
                loading={platformQuery.isPending}
                emptyTitle="Nenhum restaurante com este filtro"
                emptyDescription="Ajusta a pesquisa ou cria um novo tenant na plataforma."
                emptyAction={
                  <button
                    type="button"
                    className="dashboard-btn-forest text-sm"
                    onClick={() => setDraft({ name: "", slug: "", logoUrl: "", adminName: "", adminEmail: "", purpose: "create" })}
                  >
                    <Plus className="size-4" aria-hidden />
                    Novo restaurante
                  </button>
                }
              />
            </section>
          </div>
        ) : null}

        {tab === "users" ? <PlatformUsers /> : null}
        {tab === "connections" ? <PlatformConnections /> : null}
        {tab === "audit" ? <PlatformAudit /> : null}
        {tab === "settings" ? <PlatformSettings /> : null}
      </DashboardShell>
      <Sheet open={draft !== null} onOpenChange={(open) => { if (!open) setDraft(null); }}>
        <SheetContent
          side="right"
          className="dashboard-drawer flex h-full max-h-dvh w-full flex-col overflow-hidden border-[rgba(31,61,50,0.14)] bg-[#faf7f2]! p-0 text-[#122b22]! shadow-2xl sm:max-w-md!"
        >
          {draft ? (
            <form onSubmit={(event) => void saveTenant(event)} className="flex h-full flex-col">
              <SheetHeader className="shrink-0 border-b border-[rgba(31,61,50,0.12)] bg-white px-6 py-5 text-left">
                <SheetTitle className="text-xl! font-semibold! tracking-tight! text-[#122b22]!">
                  {draft.purpose === "admin" ? "Associar gestor" : draft.purpose === "edit" ? "Editar restaurante" : "Novo restaurante"}
                </SheetTitle>
                <SheetDescription className="text-[#3d5246]!">
                  {draft.purpose === "edit"
                    ? "O nome e o slug sÃ£o a identidade do tenant. Cores, menu e equipa ficam com o gestor."
                    : draft.purpose === "admin"
                      ? "Escolhe um gestor existente ou cria uma conta nova."
                      : "Cria o tenant e associa o gestor responsÃ¡vel."}
                </SheetDescription>
              </SheetHeader>
              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
                {draft.purpose === "admin" ? null : (
                  <>
                    <DrawerField label="Nome">
                      <input
                        className={dashField}
                        value={draft.name}
                        onChange={(event) => {
                          const name = event.target.value;
                          setDraft((current) =>
                            current ? { ...current, name, slug: current.purpose === "create" ? slugify(name) : current.slug } : current,
                          );
                        }}
                        required
                        minLength={2}
                      />
                    </DrawerField>
                    <DrawerField label="Slug">
                      <input
                        className={dashField}
                        value={draft.slug}
                        onChange={(event) => setDraft({ ...draft, slug: slugify(event.target.value) })}
                        required
                        minLength={2}
                      />
                    </DrawerField>
                  </>
                )}
                {draft.purpose === "create" ? (
                  <ImageField variant="dashboard" label="LogÃ³tipo" kind="logo" value={draft.logoUrl} onChange={(logoUrl) => setDraft({ ...draft, logoUrl })} />
                ) : null}
                {draft.purpose === "edit" ? null : (
                  <>
                    <GestorPicker
                      name={draft.adminName}
                      email={draft.adminEmail}
                      users={gestoresQuery.data?.users ?? []}
                      loading={gestoresQuery.isPending}
                      onName={(adminName) => setDraft({ ...draft, adminName })}
                      onEmail={(adminEmail) => setDraft({ ...draft, adminEmail })}
                      onPick={(user) => setDraft({ ...draft, adminName: user.name, adminEmail: user.email })}
                    />
                    <p className="rounded-xl border border-[rgba(31,61,50,0.12)] bg-white px-3.5 py-2.5 text-xs leading-relaxed text-[#3d5246]">
                      Escolhe um gestor existente para preencher o email. Um nome novo recebe um cÃ³digo para definir a password. Uma conta sem
                      restaurante fica associada e entra com a password atual.
                    </p>
                  </>
                )}
              </div>
              <SheetFooter className="shrink-0 flex-row justify-end gap-2 border-t border-[rgba(31,61,50,0.12)] bg-white px-6 py-4">
                <button type="button" className="dashboard-btn-secondary text-sm" onClick={() => setDraft(null)}>
                  Cancelar
                </button>
                <button type="submit" className="dashboard-btn-forest text-sm" disabled={saving}>
                  <SubmitLabel loading={saving} idle="Guardar" busy="A gravarâ€¦" />
                </button>
              </SheetFooter>
            </form>
          ) : null}
        </SheetContent>
      </Sheet>

      <Sheet open={access !== null} onOpenChange={(open) => { if (!open) setAccess(null); }}>
        <SheetContent
          side="right"
          className="dashboard-drawer flex h-full max-h-dvh w-full flex-col overflow-hidden border-[rgba(31,61,50,0.14)] bg-[#faf7f2]! p-0 text-[#122b22]! shadow-2xl sm:max-w-md!"
        >
          {access ? (
            <form onSubmit={(event) => void saveAccess(event)} className="flex h-full flex-col">
              <SheetHeader className="shrink-0 border-b border-[rgba(31,61,50,0.12)] bg-white px-6 py-5 text-left">
                <SheetTitle className="text-xl! font-semibold! tracking-tight! text-[#122b22]!">
                  Acesso Â· {access.name}
                </SheetTitle>
                <SheetDescription className="text-[#3d5246]!">
                  SubscriÃ§Ã£o, limites e flags do tenant. O preÃ§o vem do Stripe.
                </SheetDescription>
              </SheetHeader>
              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
                <DrawerField label="Estado da subscriÃ§Ã£o">
                  <select
                    className={dashField}
                    value={access.subscriptionStatus}
                    onChange={(event) => setAccess({ ...access, subscriptionStatus: event.target.value as SubscriptionStatus })}
                  >
                    <option value="NONE">Sem subscriÃ§Ã£o</option>
                    <option value="INCOMPLETE">Por concluir</option>
                    <option value="ACTIVE">Ativa</option>
                    <option value="PAST_DUE">Em atraso</option>
                    <option value="CANCELED">Cancelada</option>
                  </select>
                </DrawerField>
                <DrawerField label="MÃ¡ximo de mesas ativas">
                  <input
                    className={dashField}
                    inputMode="numeric"
                    placeholder="Sem limite"
                    value={access.maxTables}
                    onChange={(event) => setAccess({ ...access, maxTables: event.target.value })}
                  />
                </DrawerField>
                <div className="space-y-2.5 rounded-xl border border-[rgba(31,61,50,0.12)] bg-white p-4">
                  <label className="flex items-center gap-2.5 text-sm text-[#122b22]">
                    <input
                      type="checkbox"
                      className="size-4 accent-[#1f3d32]"
                      checked={access.planLocked}
                      onChange={(event) => setAccess({ ...access, planLocked: event.target.checked })}
                    />
                    Manter este plano quando o Stripe atualizar
                  </label>
                  <label className="flex items-center gap-2.5 text-sm text-[#122b22]">
                    <input
                      type="checkbox"
                      className="size-4 accent-[#1f3d32]"
                      checked={access.sharedCartEnabled}
                      onChange={(event) => setAccess({ ...access, sharedCartEnabled: event.target.checked })}
                    />
                    Carrinho partilhado na mesa
                  </label>
                  <label className="flex items-center gap-2.5 text-sm text-[#122b22]">
                    <input
                      type="checkbox"
                      className="size-4 accent-[#1f3d32]"
                      checked={access.smartCategoriesEnabled}
                      onChange={(event) => setAccess({ ...access, smartCategoriesEnabled: event.target.checked })}
                    />
                    Categorias com horÃ¡rio e sugestÃµes
                  </label>
                </div>
                <p className="rounded-xl border border-[rgba(31,61,50,0.12)] bg-white px-3.5 py-2.5 text-xs leading-relaxed text-[#3d5246]">
                  Um estado Ativa entra no MRR ao preÃ§o mensal. Em atraso, o estabelecimento pÃºblico fica aberto trÃªs dias e depois fecha. Sem o
                  bloqueio, o prÃ³ximo evento Stripe volta a escrever o estado.
                </p>
              </div>
              <SheetFooter className="shrink-0 flex-row justify-end gap-2 border-t border-[rgba(31,61,50,0.12)] bg-white px-6 py-4">
                <button type="button" className="dashboard-btn-secondary text-sm" onClick={() => setAccess(null)}>
                  Cancelar
                </button>
                <button type="submit" className="dashboard-btn-forest text-sm" disabled={saving}>
                  <SubmitLabel loading={saving} idle="Guardar" busy="A gravarâ€¦" />
                </button>
              </SheetFooter>
            </form>
          ) : null}
        </SheetContent>
      </Sheet>

      <Dialog
        open={pendingArchive !== null}
        onOpenChange={(open) => {
          if (!open) setPendingArchive(null);
        }}
      >
        <DialogContent className="sm:max-w-md" showCloseButton={false}>
          {pendingArchive ? (
            <>
              <DialogHeader>
                <DialogTitle>{pendingArchive.archived ? `Arquivar ${pendingArchive.name}` : `Restaurar ${pendingArchive.name}`}</DialogTitle>
                <DialogDescription>
                  {pendingArchive.archived
                    ? "O QR pÃºblico deixa de abrir. O restaurante pode ser restaurado mais tarde."
                    : "O restaurante volta a ficar disponÃ­vel na plataforma."}
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <button type="button" className="dashboard-btn-secondary text-sm" onClick={() => setPendingArchive(null)}>
                  Cancelar
                </button>
                <button
                  type="button"
                  className="dashboard-btn-forest text-sm"
                  disabled={busyId === pendingArchive.id}
                  onClick={() => void confirmArchive()}
                >
                  <SubmitLabel
                    loading={busyId === pendingArchive.id}
                    idle={pendingArchive.archived ? "Arquivar" : "Restaurar"}
                    busy="A processarâ€¦"
                  />
                </button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) {
            setPendingDelete(null);
            setDeletePhrase("");
          }
        }}
      >
        <DialogContent className="sm:max-w-md" showCloseButton={false}>
          {pendingDelete ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (deleteReady) void removeTenant(pendingDelete.id);
              }}
              className="space-y-4"
            >
              <DialogHeader>
                <DialogTitle>Eliminar {pendingDelete.name}</DialogTitle>
                <DialogDescription>A equipa, as mesas, o menu e os pedidos sÃ£o apagados. NÃ£o dÃ¡ para restaurar.</DialogDescription>
              </DialogHeader>
              <DrawerField label="Confirma com o nome ou o slug">
                <input
                  className={dashField}
                  value={deletePhrase}
                  autoComplete="off"
                  autoFocus
                  placeholder={pendingDelete.slug}
                  onChange={(event) => setDeletePhrase(event.target.value)}
                />
              </DrawerField>
              <p className="text-xs text-[#3d5246]">
                Escreve <span className="font-semibold text-[#122b22]">{pendingDelete.name}</span> ou{" "}
                <span className="font-mono font-semibold text-[#122b22]">{pendingDelete.slug}</span>.
              </p>
              <DialogFooter>
                <button
                  type="button"
                  className="dashboard-btn-secondary text-sm"
                  onClick={() => {
                    setPendingDelete(null);
                    setDeletePhrase("");
                  }}
                >
                  Cancelar
                </button>
                <button type="submit" className={dangerButtonClass} disabled={!deleteReady || busyId === pendingDelete.id}>
                  <SubmitLabel loading={busyId === pendingDelete.id} idle="Eliminar de vez" busy="A eliminarâ€¦" />
                </button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

function recount(snapshot: PlatformSnapshot, id: string, suspended: boolean): PlatformSnapshot["metrics"] {
  const current = snapshot.restaurants.find((restaurant) => restaurant.id === id);
  if (!current || current.archivedAt || current.suspended === suspended) return snapshot.metrics;
  const delta = suspended ? -1 : 1;
  return {
    ...snapshot.metrics,
    activeRestaurants: snapshot.metrics.activeRestaurants + delta,
    suspendedRestaurants: snapshot.metrics.suspendedRestaurants - delta,
  };
}
