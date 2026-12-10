"use client";

import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  ChefHat,
  CreditCard,
  Download,
  EyeOff,
  Pencil,
  Printer,
  QrCode,
  Radio,
  Store,
  UtensilsCrossed,
  Users,
} from "lucide-react";
import { api, ApiError, kitchenSocketUrl } from "@/lib/api";
import { useErrorToast } from "@/lib/toast";
import { notifyError, notifySuccess } from "@/lib/notify";
import { money } from "@/lib/format";
import { queryKeys } from "@/lib/query-keys";
import { roleLabel } from "@/lib/roles";
import { parseSession, readSessionRaw, subscribeSession } from "@/lib/session";
import {
  NEXT_STATUS,
  STATUS_LABEL,
  type DiningTable,
  type KitchenOrder,
  type MenuCategory,
  type MenuItem,
  type PublicMenu,
  type RestaurantProfile,
  type TeamMember,
} from "@/lib/types";
import { QrImage } from "@/components/qr-image";
import { BillingPanel } from "@/components/billing-panel";
import { RestaurantSetup } from "@/components/owner-setup";
import { VenuePanel } from "@/components/venue-panel";
import { ImageField } from "@/components/image-field";
import { EmptyState } from "@/components/empty-state";
import { SubmitLabel } from "@/components/submit-label";
import { Button, Field, controlClass } from "@/components/form-kit";
import { Button as UiButton } from "@/components/ui/button";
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
import { DashboardShell, type DashboardNavItem } from "@/components/dashboard/shell";
import { KpiCard } from "@/components/dashboard/kpi-card";
import { StatusBadge } from "@/components/dashboard/badge";
import { DataTable, DataTableToolbar, FilterChip } from "@/components/dashboard/data-table";
import { MenuAction, MenuDivider, RowMenu } from "@/components/dashboard/row-menu";

type Section = "venue" | "menu" | "qr" | "team" | "orders" | "analytics" | "billing";

const ADMIN_SECTIONS: Record<Section, { label: string; description: string }> = {
  venue: { label: "Estabelecimento", description: "Identidade, horários e aspeto do estabelecimento." },
  orders: { label: "Pedidos", description: "Pedidos de hoje em tempo real." },
  menu: { label: "Menu", description: "Categorias, pratos, stock e sugestões." },
  qr: { label: "QR Codes", description: "QR do estabelecimento e de cada mesa." },
  team: { label: "Equipa", description: "Convites e funções da staff." },
  analytics: { label: "Analytics", description: "Vendas do dia, ticket médio e pratos mais vendidos." },
  billing: { label: "Faturação", description: "Subscrição atual e pagamento à plataforma." },
};
type OrderFilter = "ALL" | KitchenOrder["status"];
type HiddenEntry =
  | { kind: "category"; category: MenuCategory }
  | { kind: "item"; categoryId: string; categoryName: string; item: MenuItem };

type Draft = {
  mode: "create" | "edit";
  itemId?: string;
  categoryId: string;
  name: string;
  description: string;
  price: string;
  imageUrl: string;
  isVegan: boolean;
  isGlutenFree: boolean;
  stockCount: string;
  pairId: string;
  extraId: string;
};

function editorMenu(profile: RestaurantProfile, categories: MenuCategory[]): PublicMenu {
  return {
    restaurant: {
      id: profile.id,
      name: profile.name,
      slug: profile.slug,
      logoUrl: profile.logoUrl,
      primaryColor: profile.primaryColor,
      accentColor: profile.accentColor,
      openingHours: profile.openingHours,
    },
    categories,
  };
}

function visibleCategories(categories: MenuCategory[]) {
  return categories
    .filter((category) => category.active !== false)
    .map((category) => ({ ...category, items: category.items.filter((item) => item.active !== false) }));
}

function hiddenEntries(categories: MenuCategory[]): HiddenEntry[] {
  const entries: HiddenEntry[] = [];
  for (const category of categories) {
    if (category.active === false) {
      entries.push({ kind: "category", category });
      continue;
    }
    for (const item of category.items) {
      if (item.active === false) {
        entries.push({ kind: "item", categoryId: category.id, categoryName: category.name, item });
      }
    }
  }
  return entries;
}

const emptyDraft = (categoryId: string): Draft => ({
  mode: "create",
  categoryId,
  name: "",
  description: "",
  price: "",
  imageUrl: "",
  isVegan: false,
  isGlutenFree: false,
  stockCount: "",
  pairId: "",
  extraId: "",
});

export function AdminPanel() {
  const queryClient = useQueryClient();
  const sessionRaw = useSyncExternalStore(subscribeSession, () => readSessionRaw() ?? "", () => "pending");
  const session = sessionRaw === "pending" ? null : parseSession(sessionRaw || null);
  const restaurantId = session?.user.restaurantId ?? null;
  const selfId = session?.user.id ?? "";
  const needsRestaurant = sessionRaw !== "pending" && !restaurantId;
  const [section, setSection] = useState<Section>("menu");
  useEffect(() => {
    const billing = new URLSearchParams(window.location.search).get("billing");
    if (billing === "success" || billing === "cancel") setSection("billing");
  }, []);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [categoryName, setCategoryName] = useState("");
  const [qrTable, setQrTable] = useState<DiningTable | null>(null);
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [tableCount, setTableCount] = useState("1");
  const [orderFilter, setOrderFilter] = useState<OrderFilter>("ALL");
  const [salesRange, setSalesRange] = useState<"today" | "week" | "month">("today");
  const [selectedOrder, setSelectedOrder] = useState<KitchenOrder | null>(null);
  const [ordersLive, setOrdersLive] = useState<"connecting" | "live" | "offline">("connecting");
  const enabled = Boolean(restaurantId);

  const restaurantQuery = useQuery({
    queryKey: queryKeys.restaurant,
    queryFn: () => api<RestaurantProfile>("/api/restaurants/me"),
    enabled,
  });
  const tablesQuery = useQuery({
    queryKey: queryKeys.tables,
    queryFn: () => api<DiningTable[]>("/api/restaurants/tables"),
    enabled,
  });
  const menuQuery = useQuery({
    queryKey: queryKeys.menu,
    queryFn: () => api<{ categories: MenuCategory[] }>("/api/menu"),
    enabled,
  });
  const teamQuery = useQuery({
    queryKey: queryKeys.team,
    queryFn: () => api<TeamMember[]>("/api/auth/team"),
    enabled,
  });
  const listedQuery = useQuery({
    queryKey: queryKeys.orders(restaurantId ?? "", orderFilter),
    queryFn: () =>
      api<KitchenOrder[]>(
        `/api/restaurants/${restaurantId}/orders${orderFilter === "ALL" ? "" : `?status=${orderFilter}`}`,
      ),
    enabled,
    placeholderData: keepPreviousData,
  });
  const salesQuery = useQuery({
    queryKey: queryKeys.sales(restaurantId ?? "", salesRange),
    queryFn: () =>
      api<{
        orders: number;
        sales: string;
        averageTicket: string;
        inProgress: number;
        delivered: number;
        byStatus: Record<KitchenOrder["status"], number>;
        days: { date: string; orders: number; sales: string }[];
        topDishes: { name: string; quantity: number; revenue: string }[];
      }>(`/api/restaurants/${restaurantId}/sales?range=${salesRange}`),
    enabled: enabled && section === "analytics",
  });

  const restaurant = restaurantQuery.data ?? null;
  const tables = tablesQuery.data ?? [];
  const team = teamQuery.data ?? [];
  const listedOrders = listedQuery.data ?? [];
  const menu = restaurant && menuQuery.data ? editorMenu(restaurant, menuQuery.data.categories) : null;
  const loadError =
    restaurantQuery.error ?? tablesQuery.error ?? menuQuery.error ?? listedQuery.error ?? salesQuery.error ?? teamQuery.error;
  useErrorToast(loadError instanceof ApiError ? loadError.message : loadError ? "Não foi possível carregar o painel." : null);

  useEffect(() => {
    if (!restaurantId) return;
    let cancelled = false;
    let socket: WebSocket | null = null;
    let stopped = false;
    let retry = 0;
    let timer = 0;
    let token = "";

    const connect = () => {
      socket = new WebSocket(kitchenSocketUrl(restaurantId), [`bearer.${token}`]);
      socket.onopen = () => {
        if (!cancelled) setOrdersLive("live");
        retry = 0;
      };
      socket.onclose = () => {
        if (!cancelled) setOrdersLive("offline");
        if (stopped) return;
        retry += 1;
        timer = window.setTimeout(connect, Math.min(10000, 500 * retry));
      };
      socket.onmessage = (event) => {
        let message: { event?: string; data?: { orderId?: string; status?: KitchenOrder["status"]; updatedAt?: string } };
        try {
          message = JSON.parse(String(event.data)) as typeof message;
        } catch {
          return;
        }
        if (message.event !== "NEW_ORDER" && message.event !== "ORDER_STATUS_UPDATED") return;
        if (message.event === "ORDER_STATUS_UPDATED" && message.data?.orderId && message.data.status) {
          const update = message.data;
          setSelectedOrder((current) =>
            current && current.id === update.orderId
              ? { ...current, status: update.status ?? current.status, updatedAt: update.updatedAt ?? current.updatedAt }
              : current,
          );
        }
        void queryClient.invalidateQueries({ queryKey: ["orders"] });
      };
    };

    void (async () => {
      try {
        const ticket = await fetch("/api/session/token");
        const data = (await ticket.json()) as { token?: string };
        if (!ticket.ok || !data.token) throw new Error("Sem sessão.");
        token = data.token;
      } catch {
        if (!cancelled) setOrdersLive("offline");
        return;
      }
      if (!cancelled) connect();
    })();

    return () => {
      cancelled = true;
      stopped = true;
      window.clearTimeout(timer);
      socket?.close();
    };
  }, [queryClient, restaurantId]);

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.restaurant }),
      queryClient.invalidateQueries({ queryKey: queryKeys.tables }),
      queryClient.invalidateQueries({ queryKey: queryKeys.menu }),
      queryClient.invalidateQueries({ queryKey: queryKeys.team }),
      queryClient.invalidateQueries({ queryKey: ["orders"] }),
    ]);
  }

  const navItems: DashboardNavItem[] = useMemo(
    () => [
      { id: "orders", label: "Pedidos", icon: <Radio className="size-4" />, description: ADMIN_SECTIONS.orders.description },
      { id: "menu", label: "Menu", icon: <UtensilsCrossed className="size-4" />, description: ADMIN_SECTIONS.menu.description },
      { id: "qr", label: "QR Codes", icon: <QrCode className="size-4" />, description: ADMIN_SECTIONS.qr.description },
      { id: "team", label: "Equipa", icon: <Users className="size-4" />, description: ADMIN_SECTIONS.team.description },
      { id: "analytics", label: "Analytics", icon: <BarChart3 className="size-4" />, description: ADMIN_SECTIONS.analytics.description },
      { id: "billing", label: "Faturação", icon: <CreditCard className="size-4" />, description: ADMIN_SECTIONS.billing.description },
      { id: "venue", label: "Estabelecimento", icon: <Store className="size-4" />, description: ADMIN_SECTIONS.venue.description },
    ],
    [],
  );
  const currentSection = ADMIN_SECTIONS[section];

  async function toggleSoldOut(item: MenuItem) {
    const soldOut = !item.soldOut;
    const previous = queryClient.getQueryData<{ categories: MenuCategory[] }>(queryKeys.menu);
    queryClient.setQueryData<{ categories: MenuCategory[] }>(queryKeys.menu, (current) =>
      current
        ? {
            ...current,
            categories: current.categories.map((category) => ({
              ...category,
              items: category.items.map((entry) => (entry.id === item.id ? { ...entry, soldOut } : entry)),
            })),
          }
        : current,
    );
    try {
      await api(`/api/menu/items/${item.id}/stock`, { method: "PATCH", body: { soldOut } });
    } catch (reason) {
      queryClient.setQueryData(queryKeys.menu, previous);
      notifyError(reason instanceof ApiError ? reason.message : "Não foi possível atualizar o stock.");
    }
  }

  async function saveDraft() {
    if (!draft) return;
    const price = Number(draft.price.replace(",", "."));
    if (!draft.name.trim() || Number.isNaN(price) || price < 0) {
      notifyError("Nome e preço válido são obrigatórios.");
      return;
    }
    if (draft.imageUrl && !/^https?:\/\//.test(draft.imageUrl)) {
      notifyError("A foto tem de ser um URL http ou https.");
      return;
    }
    const stockCount = draft.stockCount.trim() === "" ? null : Number(draft.stockCount);
    if (stockCount != null && (!Number.isInteger(stockCount) || stockCount < 0)) {
      notifyError("As unidades têm de ser um número inteiro.");
      return;
    }
    const suggestions = [
      draft.pairId ? { kind: "PAIR" as const, suggestedItemId: draft.pairId } : null,
      draft.extraId ? { kind: "EXTRA" as const, suggestedItemId: draft.extraId } : null,
    ].filter((entry) => entry !== null);
    setSaving(true);
    try {
      if (draft.mode === "create") {
        await api("/api/menu/items", {
          body: {
            categoryId: draft.categoryId,
            name: draft.name.trim(),
            description: draft.description.trim() || undefined,
            price,
            imageUrl: draft.imageUrl.trim() || undefined,
            sortOrder: menu?.categories.find((category) => category.id === draft.categoryId)?.items.length ?? 0,
            isVegan: draft.isVegan,
            isGlutenFree: draft.isGlutenFree,
            stockCount,
            suggestions,
          },
        });
      } else if (draft.itemId) {
        await api(`/api/menu/items/${draft.itemId}`, {
          method: "PATCH",
          body: {
            categoryId: draft.categoryId,
            name: draft.name.trim(),
            description: draft.description.trim() || null,
            price,
            imageUrl: draft.imageUrl.trim() || null,
            isVegan: draft.isVegan,
            isGlutenFree: draft.isGlutenFree,
            stockCount,
            suggestions,
          },
        });
      }
      setDraft(null);
      notifySuccess(draft.mode === "create" ? "Prato criado." : "Prato atualizado.");
      await refresh();
    } catch (reason) {
      notifyError(reason instanceof ApiError ? reason.message : "Não foi possível gravar o prato.");
    } finally {
      setSaving(false);
    }
  }

  async function createCategory() {
    if (categoryName.trim().length < 2) return;
    setSaving(true);
    try {
      await api("/api/menu/categories", {
        body: { name: categoryName.trim(), sortOrder: menu?.categories.length ?? 0 },
      });
      setCategoryName("");
      notifySuccess("Categoria criada.");
      await refresh();
    } catch (reason) {
      notifyError(reason instanceof ApiError ? reason.message : "Não foi possível criar a categoria.");
    } finally {
      setSaving(false);
    }
  }

  async function saveCategoryWindow(category: MenuCategory, from: string, until: string) {
    const availableFrom = from || null;
    const availableUntil = until || null;
    if ((availableFrom === null) !== (availableUntil === null)) {
      notifyError("Indica a hora de início e de fim, ou deixa ambas vazias.");
      return;
    }
    if (availableFrom === (category.availableFrom ?? null) && availableUntil === (category.availableUntil ?? null)) return;
    setSaving(true);
    try {
      await api(`/api/menu/categories/${category.id}`, {
        method: "PATCH",
        body: { availableFrom, availableUntil },
      });
      await refresh();
    } catch (reason) {
      notifyError(reason instanceof ApiError ? reason.message : "Não foi possível gravar o horário da categoria.");
    } finally {
      setSaving(false);
    }
  }

  async function renameCategory(category: MenuCategory, name: string) {
    const next = name.trim();
    if (next.length < 2 || next === category.name) return;
    setSaving(true);
    try {
      await api(`/api/menu/categories/${category.id}`, { method: "PATCH", body: { name: next } });
      await refresh();
    } catch (reason) {
      notifyError(reason instanceof ApiError ? reason.message : "Não foi possível renomear a categoria.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleCategoryStock(category: MenuCategory) {
    try {
      await api(`/api/menu/categories/${category.id}/stock`, { method: "PATCH", body: { soldOut: !category.soldOut } });
      await refresh();
    } catch (reason) {
      notifyError(reason instanceof ApiError ? reason.message : "Não foi possível atualizar a categoria.");
    }
  }

  async function moveCategory(index: number, direction: -1 | 1) {
    if (!menu) return;
    const next = visibleCategories(menu.categories);
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    const [moved] = next.splice(index, 1);
    if (!moved) return;
    next.splice(target, 0, moved);
    setSaving(true);
    try {
      await Promise.all(
        next.map((category, sortOrder) =>
          api(`/api/menu/categories/${category.id}`, { method: "PATCH", body: { sortOrder } }),
        ),
      );
      await refresh();
    } catch (reason) {
      notifyError(reason instanceof ApiError ? reason.message : "Não foi possível reordenar as categorias.");
    } finally {
      setSaving(false);
    }
  }

  async function moveItem(category: MenuCategory, index: number, direction: -1 | 1) {
    const next = [...category.items];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    const [moved] = next.splice(index, 1);
    if (!moved) return;
    next.splice(target, 0, moved);
    setSaving(true);
    try {
      await Promise.all(
        next.map((item, sortOrder) => api(`/api/menu/items/${item.id}`, { method: "PATCH", body: { sortOrder } })),
      );
      await refresh();
    } catch (reason) {
      notifyError(reason instanceof ApiError ? reason.message : "Não foi possível reordenar os pratos.");
    } finally {
      setSaving(false);
    }
  }

  async function hideCategory(category: MenuCategory) {
    setSaving(true);
    try {
      await api(`/api/menu/categories/${category.id}`, { method: "PATCH", body: { active: false } });
      await refresh();
    } catch (reason) {
      notifyError(reason instanceof ApiError ? reason.message : "Não foi possível ocultar a categoria.");
    } finally {
      setSaving(false);
    }
  }

  async function hideItem(item: MenuItem) {
    setSaving(true);
    try {
      await api(`/api/menu/items/${item.id}`, { method: "PATCH", body: { active: false } });
      await refresh();
    } catch (reason) {
      notifyError(reason instanceof ApiError ? reason.message : "Não foi possível ocultar o prato.");
    } finally {
      setSaving(false);
    }
  }

  async function restoreHidden(entry: HiddenEntry) {
    setSaving(true);
    try {
      if (entry.kind === "category") {
        await api(`/api/menu/categories/${entry.category.id}`, { method: "PATCH", body: { active: true } });
      } else {
        await api(`/api/menu/items/${entry.item.id}`, { method: "PATCH", body: { active: true } });
      }
      await refresh();
    } catch (reason) {
      notifyError(reason instanceof ApiError ? reason.message : "Não foi possível repor no menu.");
    } finally {
      setSaving(false);
    }
  }

  async function createTables() {
    const count = Number(tableCount);
    if (!Number.isInteger(count) || count < 1 || count > 100) {
      notifyError("Cria entre 1 e 100 mesas.");
      return;
    }
    setSaving(true);
    try {
      await api("/api/restaurants/tables", { body: { count } });
      notifySuccess(`${count} ${count === 1 ? "mesa criada" : "mesas criadas"}.`);
      await refresh();
    } catch (reason) {
      notifyError(reason instanceof ApiError ? reason.message : "Não foi possível criar as mesas.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleTable(table: DiningTable) {
    try {
      await api(`/api/tables/${table.id}`, { method: "PATCH", body: { active: !table.active } });
      await refresh();
    } catch (reason) {
      notifyError(reason instanceof ApiError ? reason.message : "Não foi possível atualizar a mesa.");
    }
  }

  async function openOrder(orderId: string) {
    try {
      const detail = normalizeKitchenOrder(await api<unknown>(`/api/orders/${orderId}`));
      if (detail) setSelectedOrder(detail);
    } catch (reason) {
      notifyError(reason instanceof ApiError ? reason.message : "Não foi possível abrir o pedido.");
    }
  }

  async function advanceOrder(order: KitchenOrder) {
    const next = NEXT_STATUS[order.status];
    if (!next) return;
    setSaving(true);
    try {
      await api(`/api/orders/${order.id}/status`, { method: "PATCH", body: { status: next } });
      notifySuccess(`Pedido: ${STATUS_LABEL[next]}`);
      await refresh();
      const detail = normalizeKitchenOrder(await api<unknown>(`/api/orders/${order.id}`));
      if (detail) setSelectedOrder(detail);
    } catch (reason) {
      notifyError(reason instanceof ApiError ? reason.message : "Não foi possível avançar o pedido.");
    } finally {
      setSaving(false);
    }
  }

  const venueUrl = restaurant ? `${windowOrigin()}/m/${restaurant.slug}` : "";

  if (needsRestaurant) {
    return <RestaurantSetup onReady={() => undefined} />;
  }

  return (
    <>
    <DashboardShell
      brand="Gestor"
      brandHint={restaurant?.name ?? "Restaurante"}
      brandIcon={<Store className="size-4" />}
      items={navItems}
      activeId={section}
      onNavigate={(id) => setSection(id as Section)}
      breadcrumbs={["Admin", currentSection.label]}
      title={currentSection.label}
      description={
        section === "qr" && restaurant
          ? `O QR aponta para /m/${restaurant.slug}`
          : currentSection.description
      }
      footer={
        <Link href="/kds" className="flex items-center gap-2 rounded-xl px-2.5 py-2 text-sm text-emerald-300 hover:bg-white/5">
          <ChefHat className="size-4" />
          Abrir KDS
        </Link>
      }
    >
      <div className="space-y-4">
          {section === "menu" && menu ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-[#0c1422] p-2">
                <input
                  value={categoryName}
                  onChange={(event) => setCategoryName(event.target.value)}
                  placeholder="Nova categoria"
                  className={`${menuField} min-w-40 flex-1`}
                />
                <Button variant="ghost" size="sm" disabled={saving} onClick={() => void createCategory()}>
                  Criar categoria
                </Button>
                <Button
                  size="sm"
                  disabled={visibleCategories(menu.categories).length === 0}
                  onClick={() => setDraft(emptyDraft(visibleCategories(menu.categories)[0]?.id ?? ""))}
                >
                  Novo prato
                </Button>
              </div>
              {visibleCategories(menu.categories).map((category, categoryIndex) => (
                <div key={category.id}>
                  <div className="mb-2 flex flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-[#0c1422] px-2 py-1.5">
                    <input
                      defaultValue={category.name}
                      key={`${category.id}-${category.name}`}
                      aria-label={`Nome de ${category.name}`}
                      onBlur={(event) => void renameCategory(category, event.target.value)}
                      className={`${menuField} min-w-36 max-w-xs flex-1`}
                    />
                    <div data-category-window className="flex items-center gap-2">
                      <label className="flex items-center gap-1.5 text-[11px] text-slate-500">
                        Início
                        <input
                          type="time"
                          aria-label={`Início de ${category.name}`}
                          defaultValue={category.availableFrom ?? ""}
                          key={`${category.id}-from-${category.availableFrom ?? ""}`}
                          onBlur={(event) => {
                            const root = event.currentTarget.closest("[data-category-window]");
                            const until = (root?.querySelector("input[data-window='until']") as HTMLInputElement | null)?.value ?? "";
                            void saveCategoryWindow(category, event.target.value, until);
                          }}
                          className={`${menuField} w-[7.25rem]`}
                        />
                      </label>
                      <label className="flex items-center gap-1.5 text-[11px] text-slate-500">
                        Fim
                        <input
                          type="time"
                          data-window="until"
                          aria-label={`Fim de ${category.name}`}
                          defaultValue={category.availableUntil ?? ""}
                          key={`${category.id}-until-${category.availableUntil ?? ""}`}
                          onBlur={(event) => {
                            const root = event.currentTarget.closest("[data-category-window]");
                            const from = (root?.querySelector("input[type='time']:not([data-window='until'])") as HTMLInputElement | null)?.value ?? "";
                            void saveCategoryWindow(category, from, event.target.value);
                          }}
                          className={`${menuField} w-[7.25rem]`}
                        />
                      </label>
                    </div>
                    <div className="ml-auto flex items-center gap-1">
                      <Switch checked={!category.soldOut} label={category.soldOut ? "Esgotada" : "Disponível"} onClick={() => void toggleCategoryStock(category)} />
                      <IconAction label="Subir categoria" disabled={categoryIndex === 0 || saving} onClick={() => void moveCategory(categoryIndex, -1)}>
                        <ArrowUp className="size-3.5" />
                      </IconAction>
                      <IconAction label="Descer categoria" disabled={categoryIndex === visibleCategories(menu.categories).length - 1 || saving} onClick={() => void moveCategory(categoryIndex, 1)}>
                        <ArrowDown className="size-3.5" />
                      </IconAction>
                      <IconAction label="Ocultar categoria" disabled={saving} onClick={() => void hideCategory(category)}>
                        <EyeOff className="size-3.5" />
                      </IconAction>
                    </div>
                  </div>
                  <div className="divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10 bg-[#0c1422]">
                    {category.items.map((item, itemIndex) => (
                      <article key={item.id} className="flex gap-3 px-3 py-3">
                        <DishThumb item={item} />
                        <div className="flex min-w-0 flex-1 flex-col">
                          <div className="flex items-start justify-between gap-3">
                            <h3 className="text-sm font-semibold leading-snug">{item.name}</h3>
                            <span className="shrink-0 text-sm font-semibold text-emerald-300">{money(item.price)}</span>
                          </div>
                          {item.description ? <p className="mt-1 line-clamp-2 text-sm leading-snug text-slate-400">{item.description}</p> : null}
                          {item.isVegan || item.isGlutenFree || item.soldOut ? (
                            <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px]">
                              {item.isVegan ? <span className="rounded-full bg-white/5 px-2 py-0.5 text-slate-300">Vegetariano</span> : null}
                              {item.isGlutenFree ? <span className="rounded-full bg-white/5 px-2 py-0.5 text-slate-300">Sem glúten</span> : null}
                              {item.soldOut ? <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-rose-200">Esgotado</span> : null}
                            </div>
                          ) : null}
                          <div className="mt-auto flex items-center justify-between gap-2 pt-2">
                            <Switch checked={!item.soldOut} label="Em stock" onClick={() => void toggleSoldOut(item)} />
                            <div className="flex gap-1">
                              <IconAction
                                label="Editar"
                                onClick={() =>
                                  setDraft({
                                    mode: "edit",
                                    itemId: item.id,
                                    categoryId: category.id,
                                    name: item.name,
                                    description: item.description ?? "",
                                    price: String(item.price),
                                    imageUrl: item.imageUrl ?? "",
                                    isVegan: item.isVegan,
                                    isGlutenFree: item.isGlutenFree,
                                    stockCount: item.stockCount == null ? "" : String(item.stockCount),
                                    pairId: item.suggestions?.find((entry) => entry.kind === "PAIR")?.suggestedItemId ?? "",
                                    extraId: item.suggestions?.find((entry) => entry.kind === "EXTRA")?.suggestedItemId ?? "",
                                  })
                                }
                              >
                                <Pencil className="size-3.5" />
                              </IconAction>
                              <IconAction label="Subir" disabled={itemIndex === 0 || saving} onClick={() => void moveItem(category, itemIndex, -1)}>
                                <ArrowUp className="size-3.5" />
                              </IconAction>
                              <IconAction label="Descer" disabled={itemIndex === category.items.length - 1 || saving} onClick={() => void moveItem(category, itemIndex, 1)}>
                                <ArrowDown className="size-3.5" />
                              </IconAction>
                              <IconAction label="Ocultar" disabled={saving} onClick={() => void hideItem(item)}>
                                <EyeOff className="size-3.5" />
                              </IconAction>
                            </div>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                </div>
              ))}
              {hiddenEntries(menu.categories).length > 0 ? (
                <div className="space-y-2 rounded-3xl border border-white/10 bg-[#0c1422] p-4">
                  <h2 className="text-sm uppercase tracking-wide text-slate-400">Ocultos no menu público</h2>
                  {hiddenEntries(menu.categories).map((entry) => (
                    <div key={entry.kind === "category" ? entry.category.id : entry.item.id} className="flex items-center justify-between gap-2 text-sm">
                      <span>{entry.kind === "category" ? entry.category.name : `${entry.item.name} · ${entry.categoryName}`}</span>
                      <Button variant="ghost" disabled={saving} onClick={() => void restoreHidden(entry)}>
                        Repor
                      </Button>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          {section === "venue" && restaurant ? (
            <VenuePanel
              key={`${restaurant.id}-${restaurant.slug}-${restaurant.primaryColor ?? ""}-${restaurant.accentColor ?? ""}-${restaurant.openingHours ?? ""}-${restaurant.timezone ?? ""}-${restaurant.logoUrl ?? ""}`}
              restaurant={restaurant}
              onSaved={refresh}
            />
          ) : null}

          {section === "qr" && restaurant ? (
            <QrSection
              restaurant={restaurant}
              tables={tables}
              venueUrl={venueUrl}
              tableCount={tableCount}
              saving={saving}
              onTableCount={setTableCount}
              onCreateTables={() => void createTables()}
              onToggleTable={(table) => void toggleTable(table)}
              onPreview={(table) => {
                setQrUrl(null);
                setQrTable(table);
              }}
            />
          ) : null}

          {section === "team" ? (
            <TeamPanel selfId={selfId} team={team} loading={teamQuery.isPending} onRefresh={refresh} />
          ) : null}

          {section === "orders" ? (
            <OrdersBoard
              live={ordersLive}
              filter={orderFilter}
              onFilter={setOrderFilter}
              orders={listedOrders}
              loading={listedQuery.isPending}
              onOpen={(id) => void openOrder(id)}
            />
          ) : null}

          {section === "analytics" ? (
            <div className="space-y-5">
              <div className="flex gap-2">
                {(
                  [
                    ["today", "Hoje"],
                    ["week", "7 dias"],
                    ["month", "Mês"],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSalesRange(id)}
                    className={`rounded-full px-3 py-1 text-xs ${salesRange === id ? "bg-emerald-500 text-slate-950" : "bg-white/5 text-slate-300"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <section className="grid gap-3 sm:grid-cols-3">
                <KpiCard
                  label={salesRange === "today" ? "Vendas do dia" : salesRange === "week" ? "Vendas em 7 dias" : "Vendas do mês"}
                  value={money(salesQuery.data?.sales ?? 0)}
                  trend={{
                    label: `${salesQuery.data?.orders ?? 0} ${(salesQuery.data?.orders ?? 0) === 1 ? "pedido" : "pedidos"}`,
                    tone: (salesQuery.data?.orders ?? 0) > 0 ? "up" : "flat",
                  }}
                />
                <KpiCard
                  label="Ticket médio"
                  value={money(salesQuery.data?.averageTicket ?? 0)}
                  trend={{ label: "No período", tone: "flat" }}
                />
                <KpiCard
                  label="Em curso"
                  value={String(salesQuery.data?.inProgress ?? 0)}
                  trend={{ label: `${salesQuery.data?.delivered ?? 0} entregues`, tone: "flat" }}
                />
              </section>
              <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {(["PENDING", "PREPARING", "READY", "DELIVERED"] as const).map((status) => (
                  <article key={status} className="rounded-2xl border border-white/10 bg-[#101826] p-4">
                    <p className="text-xs uppercase tracking-wide text-slate-400">{STATUS_LABEL[status]}</p>
                    <p className="mt-2 text-2xl font-semibold">{salesQuery.data?.byStatus[status] ?? 0}</p>
                  </article>
                ))}
              </section>
              {salesRange !== "today" && (salesQuery.data?.days.length ?? 0) > 0 ? (
                <section>
                  <h2 className="mb-3 text-sm font-semibold text-slate-200">Por dia</h2>
                  <DataTable
                    columns={[
                      { key: "dia", header: "Dia" },
                      { key: "pedidos", header: "Pedidos", align: "right" },
                      { key: "vendas", header: "Vendas", align: "right" },
                    ]}
                    rows={(salesQuery.data?.days ?? []).map((day) => ({
                      id: day.date,
                      cells: { dia: day.date, pedidos: day.orders, vendas: money(day.sales) },
                    }))}
                    emptyTitle="Sem vendas neste período"
                    emptyDescription="Os dias com pedidos aparecem aqui."
                    pageSize={8}
                  />
                </section>
              ) : null}
              <section>
                <h2 className="mb-3 text-sm font-semibold text-slate-200">Pratos mais vendidos</h2>
                <DataTable
                  columns={[
                    { key: "prato", header: "Prato" },
                    { key: "qtd", header: "Qtd.", align: "right" },
                    { key: "receita", header: "Receita", align: "right" },
                  ]}
                  rows={(salesQuery.data?.topDishes ?? []).map((dish) => ({
                    id: dish.name,
                    cells: {
                      prato: dish.name,
                      qtd: dish.quantity,
                      receita: money(dish.revenue),
                    },
                  }))}
                  emptyTitle="Ainda não há vendas neste período"
                  emptyDescription="Os pratos mais pedidos aparecem aqui."
                  pageSize={5}
                />
              </section>
            </div>
          ) : null}

          {section === "billing" ? <BillingPanel /> : null}
      </div>
    </DashboardShell>

      <Sheet open={draft !== null} onOpenChange={(open) => { if (!open) setDraft(null); }}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
          {draft ? (
            <div className="flex h-full flex-col">
              <SheetHeader>
                <SheetTitle>{draft.mode === "create" ? "Novo prato" : "Editar prato"}</SheetTitle>
                <SheetDescription>Nome, preço, alergénios, stock e sugestões no menu.</SheetDescription>
              </SheetHeader>
              <div className="flex flex-1 flex-col gap-3 px-4">
                <Field label="Categoria">
                  <select
                    className={controlClass}
                    value={draft.categoryId}
                    onChange={(event) => setDraft({ ...draft, categoryId: event.target.value })}
                  >
                    {visibleCategories(menu?.categories ?? []).map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Nome">
                  <input className={controlClass} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
                </Field>
                <Field label="Descrição">
                  <input
                    className={controlClass}
                    value={draft.description}
                    onChange={(event) => setDraft({ ...draft, description: event.target.value })}
                  />
                </Field>
                <Field label="Preço">
                  <input
                    className={controlClass}
                    inputMode="decimal"
                    value={draft.price}
                    onChange={(event) => setDraft({ ...draft, price: event.target.value })}
                  />
                </Field>
                <ImageField label="Foto" kind="dish" value={draft.imageUrl} onChange={(imageUrl) => setDraft({ ...draft, imageUrl })} />
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={draft.isVegan} onChange={(event) => setDraft({ ...draft, isVegan: event.target.checked })} />
                  Vegetariano
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={draft.isGlutenFree}
                    onChange={(event) => setDraft({ ...draft, isGlutenFree: event.target.checked })}
                  />
                  Sem glúten
                </label>
                <Field label="Unidades em stock">
                  <input
                    className={controlClass}
                    inputMode="numeric"
                    value={draft.stockCount}
                    placeholder="Vazio = sem controlo"
                    onChange={(event) => setDraft({ ...draft, stockCount: event.target.value.replace(/[^\d]/g, "") })}
                  />
                </Field>
                <Field label="Combina com">
                  <select className={controlClass} value={draft.pairId} onChange={(event) => setDraft({ ...draft, pairId: event.target.value })}>
                    <option value="">Nenhum</option>
                    {visibleCategories(menu?.categories ?? []).flatMap((category) =>
                      category.items
                        .filter((item) => item.id !== draft.itemId)
                        .map((item) => (
                          <option key={`pair-${item.id}`} value={item.id}>
                            {item.name}
                          </option>
                        )),
                    )}
                  </select>
                </Field>
                <Field label="Extra">
                  <select className={controlClass} value={draft.extraId} onChange={(event) => setDraft({ ...draft, extraId: event.target.value })}>
                    <option value="">Nenhum</option>
                    {visibleCategories(menu?.categories ?? []).flatMap((category) =>
                      category.items
                        .filter((item) => item.id !== draft.itemId)
                        .map((item) => (
                          <option key={`extra-${item.id}`} value={item.id}>
                            {item.name} · {money(item.price)}
                          </option>
                        )),
                    )}
                  </select>
                </Field>
              </div>
              <SheetFooter>
                <UiButton type="button" variant="outline" onClick={() => setDraft(null)}>
                  Cancelar
                </UiButton>
                <UiButton type="button" disabled={saving} onClick={() => void saveDraft()}>
                  <SubmitLabel loading={saving} idle="Guardar" busy="A gravar…" />
                </UiButton>
              </SheetFooter>
            </div>
          ) : null}
        </SheetContent>
      </Sheet>

      <Dialog open={selectedOrder !== null} onOpenChange={(open) => { if (!open) setSelectedOrder(null); }}>
        <DialogContent className="sm:max-w-md">
          {selectedOrder ? (
            <>
              <DialogHeader>
                <DialogTitle>Mesa {selectedOrder.table.number}</DialogTitle>
                <DialogDescription>
                  {STATUS_LABEL[selectedOrder.status]} · {money(selectedOrder.totalAmount)}
                </DialogDescription>
              </DialogHeader>
              <ul className="space-y-1 text-sm">
                {selectedOrder.items.map((item, index) => (
                  <li key={`${selectedOrder.id}-${index}`}>
                    {item.quantity}× {item.name}
                    {item.notes ? <span className="text-slate-400"> — {item.notes}</span> : null}
                  </li>
                ))}
              </ul>
              {selectedOrder.notes ? <p className="text-sm italic text-slate-400">{selectedOrder.notes}</p> : null}
              {NEXT_STATUS[selectedOrder.status] ? (
                <DialogFooter>
                  <UiButton type="button" disabled={saving} onClick={() => void advanceOrder(selectedOrder)}>
                    <SubmitLabel
                      loading={saving}
                      idle={`Avançar para ${STATUS_LABEL[NEXT_STATUS[selectedOrder.status] ?? "DELIVERED"]}`}
                      busy="A atualizar…"
                    />
                  </UiButton>
                </DialogFooter>
              ) : null}
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog
        open={qrTable !== null && restaurant !== null}
        onOpenChange={(open) => {
          if (!open) setQrTable(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          {qrTable && restaurant ? (
            <>
              <DialogHeader>
                <DialogTitle>Mesa {qrTable.number}</DialogTitle>
                <DialogDescription>QR desta mesa para o menu público.</DialogDescription>
              </DialogHeader>
              <QrCard
                table={qrTable}
                slug={restaurant.slug}
                fgColor={restaurant.primaryColor}
                accentColor={restaurant.accentColor}
                logoUrl={restaurant.logoUrl}
                dataUrl={qrUrl}
                onReady={setQrUrl}
              />
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

function waitLabel(createdAt: string, now: number) {
  const mins = Math.max(0, Math.floor((now - new Date(createdAt).getTime()) / 60_000));
  if (mins < 1) return "<1 min";
  if (mins < 60) return `${mins} min`;
  return `${Math.floor(mins / 60)}h ${mins % 60}m`;
}

function orderTone(status: KitchenOrder["status"]): "amber" | "sky" | "emerald" | "slate" {
  if (status === "PENDING") return "amber";
  if (status === "PREPARING") return "sky";
  if (status === "READY") return "emerald";
  return "slate";
}

function OrdersBoard({
  live,
  filter,
  onFilter,
  orders,
  loading,
  onOpen,
}: {
  live: "connecting" | "live" | "offline";
  filter: OrderFilter;
  onFilter: (value: OrderFilter) => void;
  orders: KitchenOrder[];
  loading: boolean;
  onOpen: (id: string) => void;
}) {
  const now = useNow();
  const columns: KitchenOrder["status"][] = ["PENDING", "PREPARING", "READY", "DELIVERED"];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto flex items-center gap-2 text-xs text-slate-400">
          <span className={`size-2 rounded-full ${live === "live" ? "bg-emerald-400" : "bg-amber-400"}`} />
          {live === "live" ? "Em direto" : live === "connecting" ? "A ligar aos pedidos…" : "Sem ligação em direto"}
        </p>
        {(["ALL", ...columns] as const).map((status) => (
          <FilterChip key={status} active={filter === status} onClick={() => onFilter(status)}>
            {status === "ALL" ? "Kanban" : STATUS_LABEL[status]}
          </FilterChip>
        ))}
      </div>

      {loading ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="h-40 animate-pulse rounded-xl border border-white/10 bg-[#0c121c]" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <EmptyState icon={UtensilsCrossed} title="Ainda não há pedidos" description="Os pedidos de hoje aparecem aqui em tempo real." />
      ) : filter === "ALL" ? (
        <div className="grid gap-3 xl:grid-cols-4">
          {columns.map((status) => {
            const columnOrders = orders.filter((order) => order.status === status);
            return (
              <section key={status} className="min-h-48 rounded-xl border border-white/10 bg-[#0c121c] p-2">
                <div className="mb-2 flex items-center justify-between px-1">
                  <StatusBadge tone={orderTone(status)}>{STATUS_LABEL[status]}</StatusBadge>
                  <span className="tabular-nums text-xs text-slate-500">{columnOrders.length}</span>
                </div>
                <div className="space-y-2">
                  {columnOrders.map((order) => (
                    <OrderCard key={order.id} order={order} now={now} onOpen={onOpen} />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {orders.map((order) => (
            <OrderCard key={order.id} order={order} now={now} onOpen={onOpen} />
          ))}
        </div>
      )}
    </div>
  );
}

function OrderCard({
  order,
  now,
  onOpen,
}: {
  order: KitchenOrder;
  now: number;
  onOpen: (id: string) => void;
}) {
  const wait = waitLabel(order.createdAt, now);
  const urgent = !["DELIVERED"].includes(order.status) && now - new Date(order.createdAt).getTime() > 15 * 60_000;
  return (
    <button
      type="button"
      onClick={() => onOpen(order.id)}
      className={`w-full rounded-xl border p-3 text-left transition hover:border-emerald-400/40 ${
        urgent ? "border-amber-400/40 bg-amber-500/10" : "border-white/10 bg-[#070b14]"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-slate-100">Mesa {order.table.number}</p>
          <p className="mt-0.5 text-[11px] text-slate-500">{order.items.length} itens</p>
        </div>
        <StatusBadge tone={orderTone(order.status)}>{STATUS_LABEL[order.status]}</StatusBadge>
      </div>
      <div className="mt-3 flex items-end justify-between gap-2">
        <p className={`text-xs font-medium tabular-nums ${urgent ? "text-amber-200" : "text-slate-400"}`}>{wait}</p>
        <p className="text-sm font-semibold tabular-nums text-slate-100">{money(order.totalAmount)}</p>
      </div>
    </button>
  );
}

function QrSection({
  restaurant,
  tables,
  venueUrl,
  tableCount,
  saving,
  onTableCount,
  onCreateTables,
  onToggleTable,
  onPreview,
}: {
  restaurant: RestaurantProfile;
  tables: DiningTable[];
  venueUrl: string;
  tableCount: string;
  saving: boolean;
  onTableCount: (value: string) => void;
  onCreateTables: () => void;
  onToggleTable: (table: DiningTable) => void;
  onPreview: (table: DiningTable) => void;
}) {
  return (
    <div className="space-y-4">
      <article className="rounded-xl border border-white/10 bg-[#0c121c] p-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-100">QR do estabelecimento</p>
            <p className="mt-1 break-all font-mono text-[11px] text-slate-500">{venueUrl}</p>
          </div>
          {venueUrl ? (
            <QrImage
              value={venueUrl}
              caption={`QR de ${restaurant.name}`}
              fgColor={restaurant.primaryColor}
              accentColor={restaurant.accentColor}
              logoUrl={restaurant.logoUrl}
            />
          ) : null}
        </div>
      </article>

      <div className="flex flex-wrap items-end gap-2">
        <Field label="Quantas mesas">
          <input
            className={`${controlClass} h-8 w-28 rounded-lg py-1.5`}
            inputMode="numeric"
            value={tableCount}
            onChange={(event) => onTableCount(event.target.value.replace(/\D/g, ""))}
          />
        </Field>
        <UiButton variant="outline" disabled={saving} onClick={onCreateTables}>
          <SubmitLabel loading={saving} idle="Criar mesas" busy="A criar…" />
        </UiButton>
      </div>

      {tables.length === 0 ? (
        <EmptyState icon={QrCode} title="Ainda não há mesas" description="Cria mesas para gerar um QR por cada uma." />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {tables.map((table) => (
            <TableQrTile
              key={table.id}
              table={table}
              slug={restaurant.slug}
              fgColor={restaurant.primaryColor}
              accentColor={restaurant.accentColor}
              logoUrl={restaurant.logoUrl}
              onToggle={() => onToggleTable(table)}
              onPreview={() => onPreview(table)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function TableQrTile({
  table,
  slug,
  fgColor,
  accentColor,
  logoUrl,
  onToggle,
  onPreview,
}: {
  table: DiningTable;
  slug: string;
  fgColor: string | null;
  accentColor: string | null;
  logoUrl: string | null;
  onToggle: () => void;
  onPreview: () => void;
}) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const value = `${windowOrigin()}/m/${slug}?mesa=${table.qrToken}`;

  function printQr() {
    if (!dataUrl) {
      notifyError("O QR ainda está a gerar.");
      return;
    }
    const popup = window.open("", "_blank", "noopener,noreferrer,width=480,height=640");
    if (!popup) {
      notifyError("Permite pop-ups para imprimir o QR.");
      return;
    }
    popup.document.write(
      `<html><head><title>Mesa ${table.number}</title></head><body style="margin:0;display:grid;place-items:center;min-height:100vh;font-family:sans-serif"><img src="${dataUrl}" alt="QR mesa ${table.number}" style="width:320px;height:320px"/><p>Mesa ${table.number}</p></body></html>`,
    );
    popup.document.close();
    popup.focus();
    popup.print();
  }

  return (
    <article className="rounded-xl border border-white/10 bg-[#0c121c] p-3">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold">Mesa {table.number}</p>
          <StatusBadge tone={table.active ? "emerald" : "slate"}>{table.active ? "Ativa" : "Inativa"}</StatusBadge>
        </div>
        <RowMenu>
          <MenuAction tone="slate" onClick={onPreview}>
            Ampliar
          </MenuAction>
          <MenuAction
            tone="sky"
            onClick={() => {
              if (!dataUrl) {
                notifyError("O QR ainda está a gerar.");
                return;
              }
              const link = document.createElement("a");
              link.href = dataUrl;
              link.download = `mesa-${table.number}.png`;
              link.click();
              notifySuccess("PNG descarregado.");
            }}
          >
            <span className="inline-flex items-center gap-1.5">
              <Download className="size-3.5" /> Descarregar
            </span>
          </MenuAction>
          <MenuAction tone="emerald" onClick={printQr}>
            <span className="inline-flex items-center gap-1.5">
              <Printer className="size-3.5" /> Imprimir
            </span>
          </MenuAction>
          <MenuDivider />
          <MenuAction tone={table.active ? "amber" : "emerald"} onClick={onToggle}>
            {table.active ? "Desativar" : "Ativar"}
          </MenuAction>
        </RowMenu>
      </div>
      <div className="flex justify-center">
        <div className="scale-75 origin-top">
          <QrImage
            value={value}
            caption={`QR da mesa ${table.number}`}
            fgColor={fgColor}
            accentColor={accentColor}
            logoUrl={logoUrl}
            onReady={setDataUrl}
          />
        </div>
      </div>
      <p className="mt-1 truncate font-mono text-[10px] text-slate-500">{value}</p>
    </article>
  );
}

function QrCard({
  table,
  slug,
  fgColor,
  accentColor,
  logoUrl,
  dataUrl,
  onReady,
}: {
  table: DiningTable;
  slug: string;
  fgColor: string | null;
  accentColor: string | null;
  logoUrl: string | null;
  dataUrl: string | null;
  onReady: (url: string) => void;
}) {
  const value = `${windowOrigin()}/m/${slug}?mesa=${table.qrToken}`;
  return (
    <div className="space-y-3 text-center">
      <div className="flex justify-center">
        <QrImage
          value={value}
          caption={`QR da mesa ${table.number}`}
          fgColor={fgColor}
          accentColor={accentColor}
          logoUrl={logoUrl}
          onReady={onReady}
        />
      </div>
      <p className="break-all text-xs text-slate-400">{value}</p>
      {!table.active ? <p className="text-sm text-rose-200">Esta mesa está inativa. O QR público não abre.</p> : null}
      {dataUrl ? (
        <div className="flex justify-center gap-2">
          <UiButton size="sm" variant="outline" asChild>
            <a href={dataUrl} download={`mesa-${table.number}.png`}>
              Descarregar PNG
            </a>
          </UiButton>
        </div>
      ) : null}
    </div>
  );
}

function staffBadge(role: TeamMember["role"]) {
  if (role === "KITCHEN") return { label: "Cozinha", tone: "amber" as const };
  if (role === "ADMIN") return { label: "Gestor", tone: "emerald" as const };
  return { label: roleLabel(role), tone: "slate" as const };
}

function TeamPanel({
  selfId,
  team,
  loading,
  onRefresh,
}: {
  selfId: string;
  team: TeamMember[];
  loading: boolean;
  onRefresh: () => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"ADMIN" | "KITCHEN">("KITCHEN");
  const [saving, setSaving] = useState(false);

  async function invite() {
    setSaving(true);
    try {
      await api("/api/auth/invite", { body: { name, email, role: inviteRole } });
      setName("");
      setEmail("");
      notifySuccess("Convite enviado. A pessoa usa o código do email para escolher a palavra-passe.");
      await onRefresh();
    } catch (reason) {
      notifyError(reason instanceof ApiError ? reason.message : "Não foi possível convidar.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleMember(member: TeamMember) {
    try {
      await api(`/api/auth/members/${member.id}`, { method: "PATCH", body: { active: !member.active } });
      notifySuccess(member.active ? "Conta desativada." : "Conta reativada.");
      await onRefresh();
    } catch (reason) {
      notifyError(reason instanceof ApiError ? reason.message : "Não foi possível atualizar.");
    }
  }

  return (
    <div className="space-y-4">
      <article className="rounded-xl border border-white/10 bg-[#0c121c] p-4">
        <h2 className="text-sm font-semibold">Convidar funcionário</h2>
        <p className="mt-1 text-xs text-slate-500">
          A cozinha abre o KDS e marca pratos esgotados. O gestor configura o estabelecimento, a equipa e a subscrição.
        </p>
        <div className="mt-4 grid gap-2 md:grid-cols-[1fr_1fr_160px_auto]">
          <input className={`${controlClass} h-8 rounded-lg py-1.5`} placeholder="Nome" value={name} onChange={(event) => setName(event.target.value)} />
          <input className={`${controlClass} h-8 rounded-lg py-1.5`} placeholder="Email" value={email} onChange={(event) => setEmail(event.target.value)} />
          <select
            className={`${controlClass} h-8 rounded-lg py-1.5`}
            value={inviteRole}
            onChange={(event) => setInviteRole(event.target.value as "ADMIN" | "KITCHEN")}
          >
            <option value="KITCHEN">Cozinha</option>
            <option value="ADMIN">Gestor</option>
          </select>
          <UiButton disabled={saving} onClick={() => void invite()}>
            <SubmitLabel loading={saving} idle="Enviar convite" busy="A enviar…" />
          </UiButton>
        </div>
      </article>

      <div>
        <DataTableToolbar>
          <p className="text-xs text-slate-500">
            {team.length} {team.length === 1 ? "conta" : "contas"} na equipa
          </p>
        </DataTableToolbar>
        <DataTable
          columns={[
            { key: "pessoa", header: "Pessoa" },
            { key: "funcao", header: "Função" },
            { key: "estado", header: "Estado" },
            { key: "acoes", header: "", align: "right", className: "w-12" },
          ]}
          rows={team.map((member) => {
            const badge = staffBadge(member.role);
            return {
              id: member.id,
              cells: {
                pessoa: (
                  <div>
                    <p className="text-sm font-medium">{member.name}</p>
                    <p className="text-[11px] text-slate-500">{member.email}</p>
                  </div>
                ),
                funcao: <StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>,
                estado:
                  member.id === selfId ? (
                    <StatusBadge tone="sky">A tua conta</StatusBadge>
                  ) : (
                    <StatusBadge tone={member.active ? "emerald" : "slate"}>{member.active ? "Ativa" : "Inativa"}</StatusBadge>
                  ),
                acoes:
                  member.id === selfId ? null : (
                    <div className="flex justify-end">
                      <RowMenu>
                        <MenuAction tone={member.active ? "amber" : "emerald"} onClick={() => void toggleMember(member)}>
                          {member.active ? "Desativar" : "Reativar"}
                        </MenuAction>
                      </RowMenu>
                    </div>
                  ),
              },
            };
          })}
          loading={loading}
          emptyTitle="Ainda não há membros na equipa"
          emptyDescription="Convida um gestor ou alguém da cozinha para começar."
        />
      </div>
    </div>
  );
}

const menuField =
  "rounded-lg border border-white/10 bg-[#070b14] px-2.5 py-1.5 text-sm text-white outline-none ring-emerald-500/40 placeholder:text-slate-500 focus:ring-2";

function Switch({
  checked,
  label,
  onClick,
}: {
  checked: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={onClick} className="inline-flex items-center gap-2 text-xs text-slate-400">
      <span className={`relative h-5 w-9 shrink-0 rounded-full transition ${checked ? "bg-emerald-500" : "bg-white/15"}`}>
        <span className={`absolute top-0.5 size-4 rounded-full bg-white transition ${checked ? "left-4" : "left-0.5"}`} />
      </span>
      {label}
    </button>
  );
}

function IconAction({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="grid size-8 place-items-center rounded-lg bg-white/5 text-slate-300 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
    >
      {children}
    </button>
  );
}

function DishThumb({ item }: { item: MenuItem }) {
  if (item.imageUrl) {
    return (
      <div
        role="img"
        aria-label={item.name}
        className={`size-24 shrink-0 rounded-xl bg-cover bg-center ${item.soldOut ? "opacity-50 grayscale" : ""}`}
        style={{ backgroundImage: `url("${item.imageUrl}")` }}
      />
    );
  }
  return (
    <div className={`grid size-24 shrink-0 place-items-center rounded-xl bg-white/5 text-2xl font-semibold text-white/70 ${item.soldOut ? "opacity-50" : ""}`}>
      {item.name.slice(0, 1)}
    </div>
  );
}

function windowOrigin() {
  if (typeof window === "undefined") return "";
  return window.location.origin;
}

function normalizeKitchenOrder(value: unknown): KitchenOrder | null {
  if (!value || typeof value !== "object") return null;
  const order = value as {
    id?: unknown;
    status?: unknown;
    notes?: unknown;
    totalAmount?: unknown;
    createdAt?: unknown;
    updatedAt?: unknown;
    table?: { number?: unknown };
    items?: { name?: unknown; quantity?: unknown; notes?: string | null }[];
  };
  if (typeof order.id !== "string" || typeof order.status !== "string" || typeof order.table?.number !== "number") return null;
  if (!["PENDING", "PREPARING", "READY", "DELIVERED"].includes(order.status)) return null;
  return {
    id: order.id,
    status: order.status as KitchenOrder["status"],
    notes: typeof order.notes === "string" ? order.notes : null,
    totalAmount: typeof order.totalAmount === "string" || typeof order.totalAmount === "number" ? order.totalAmount : 0,
    createdAt: typeof order.createdAt === "string" ? order.createdAt : new Date().toISOString(),
    updatedAt: typeof order.updatedAt === "string" ? order.updatedAt : new Date().toISOString(),
    table: { number: order.table.number },
    items: Array.isArray(order.items)
      ? order.items
          .filter((item) => typeof item.name === "string" && typeof item.quantity === "number")
          .map((item) => ({ name: item.name as string, quantity: item.quantity as number, notes: item.notes }))
      : [],
  };
}
