"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  ChefHat,
  ClipboardCopy,
  Clock,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  Pencil,
  Plus,
  Printer,
  QrCode,
  Radio,
  Search,
  Store,
  Trash2,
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
import { EstablishmentLogo } from "@/components/establishment-logo";
import { QrImage } from "@/components/qr-image";
import { BillingPanel } from "@/components/billing-panel";
import { RestaurantSetup } from "@/components/owner-setup";
import { VenuePanel } from "@/components/venue-panel";
import { ImageField } from "@/components/image-field";
import { EmptyState } from "@/components/empty-state";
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
import { DashboardShell, type DashboardNavItem } from "@/components/dashboard/shell";
import { KpiCard, KpiStripItem } from "@/components/dashboard/kpi-card";
import { StatusBadge } from "@/components/dashboard/badge";
import { DataTable, DataTableToolbar, FilterChip } from "@/components/dashboard/data-table";
import { MenuAction, MenuDivider, RowMenu } from "@/components/dashboard/row-menu";

type Section = "venue" | "menu" | "qr" | "team" | "orders" | "analytics" | "billing";

const ADMIN_SECTIONS: Record<Section, { label: string; description: string }> = {
  venue: { label: "Estabelecimento", description: "Identidade, horários e aspeto do estabelecimento." },
  orders: { label: "Pedidos", description: "Pedidos de hoje em tempo real." },
  menu: { label: "Ementa", description: "Categorias, pratos, stock e sugestões." },
  qr: { label: "QR Codes", description: "Um QR na entrada. Um QR por mesa." },
  team: { label: "Equipa", description: "Convites e funções da staff." },
  analytics: { label: "Analytics", description: "Vendas do dia, ticket médio e pratos mais vendidos." },
  billing: { label: "Faturação", description: "Subscrição atual e pagamento à plataforma." },
};
type OrderFilter = "ALL" | KitchenOrder["status"];
type MenuStockFilter = "ALL" | "IN_STOCK" | "SOLD_OUT";

const MENU_QUICK_CATEGORIES = ["Entradas", "Pratos Principais", "Sobremesas", "Bebidas"] as const;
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

function filterMenuCategories(categories: MenuCategory[], search: string, stock: MenuStockFilter) {
  const q = search.trim().toLowerCase();
  return visibleCategories(categories)
    .map((category) => ({
      ...category,
      items: category.items.filter((item) => {
        if (stock === "IN_STOCK" && item.soldOut) return false;
        if (stock === "SOLD_OUT" && !item.soldOut) return false;
        if (q && !item.name.toLowerCase().includes(q)) return false;
        return true;
      }),
    }))
    .filter((category) => !q || category.items.length > 0);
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
  const searchParams = useSearchParams();
  const billingParam = searchParams.get("billing");
  const [section, setSection] = useState<Section>(
    billingParam === "success" || billingParam === "cancel" ? "billing" : "menu",
  );
  const [pendingHide, setPendingHide] = useState<HiddenEntry | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [categoryName, setCategoryName] = useState("");
  const [categoryComposerOpen, setCategoryComposerOpen] = useState(false);
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [scheduleCategoryId, setScheduleCategoryId] = useState<string | null>(null);
  const [menuSearch, setMenuSearch] = useState("");
  const [menuStockFilter, setMenuStockFilter] = useState<MenuStockFilter>("ALL");
  const [qrTable, setQrTable] = useState<DiningTable | null>(null);
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [tableCount, setTableCount] = useState("1");
  const [orderView, setOrderView] = useState<"kanban" | "list">("kanban");
  const [orderStatusFilter, setOrderStatusFilter] = useState<OrderFilter>("ALL");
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
  const orderListFilter = orderView === "kanban" ? "ALL" : orderStatusFilter;
  const listedQuery = useQuery({
    queryKey: queryKeys.orders(restaurantId ?? "", orderListFilter),
    queryFn: () =>
      api<KitchenOrder[]>(
        `/api/restaurants/${restaurantId}/orders${orderListFilter === "ALL" ? "" : `?status=${orderListFilter}`}`,
      ),
    enabled,
    placeholderData: keepPreviousData,
  });
  const orderCountsQuery = useQuery({
    queryKey: queryKeys.orders(restaurantId ?? "", "ALL"),
    queryFn: () => api<KitchenOrder[]>(`/api/restaurants/${restaurantId}/orders`),
    enabled: enabled && section === "orders",
  });
  const orderStatusCounts = useMemo(() => {
    const orders = orderCountsQuery.data ?? [];
    const counts: Record<OrderFilter, number> = {
      ALL: orders.length,
      PENDING: 0,
      PREPARING: 0,
      READY: 0,
      DELIVERED: 0,
    };
    for (const order of orders) counts[order.status] += 1;
    return counts;
  }, [orderCountsQuery.data]);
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
      const wsUrl = kitchenSocketUrl(restaurantId);
      if (!wsUrl) {
        if (!cancelled) setOrdersLive("offline");
        return;
      }
      socket = new WebSocket(wsUrl, [`bearer.${token}`]);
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
      { id: "menu", label: "Ementa", icon: <UtensilsCrossed className="size-4" />, description: ADMIN_SECTIONS.menu.description },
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
      notifySuccess(soldOut ? `"${item.name}" marcado como esgotado.` : `"${item.name}" disponível novamente.`);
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

  async function createCategory(presetName?: string) {
    const name = (presetName ?? categoryName).trim();
    if (name.length < 2) return;
    setSaving(true);
    try {
      await api("/api/menu/categories", {
        body: { name, sortOrder: menu?.categories.length ?? 0 },
      });
      if (!presetName) setCategoryName("");
      setCategoryComposerOpen(false);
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
      notifySuccess("Horário da categoria atualizado.");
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
      notifySuccess("Categoria atualizada.");
      await refresh();
    } catch (reason) {
      notifyError(reason instanceof ApiError ? reason.message : "Não foi possível renomear a categoria.");
    } finally {
      setSaving(false);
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
      notifySuccess(`Categoria "${category.name}" removida da ementa.`);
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
      notifySuccess(`"${item.name}" removido da ementa.`);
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
        notifySuccess(`Categoria "${entry.category.name}" reposta na ementa.`);
      } else {
        await api(`/api/menu/items/${entry.item.id}`, { method: "PATCH", body: { active: true } });
        notifySuccess(`"${entry.item.name}" reposto na ementa.`);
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
      notifySuccess(table.active ? `Mesa ${table.number} desativada.` : `Mesa ${table.number} ativada.`);
      await refresh();
    } catch (reason) {
      notifyError(reason instanceof ApiError ? reason.message : "Não foi possível atualizar a mesa.");
    }
  }

  async function setTablesActive(targetTables: DiningTable[], active: boolean) {
    const toChange = targetTables.filter((table) => table.active !== active);
    if (toChange.length === 0) return;
    setSaving(true);
    try {
      await Promise.all(
        toChange.map((table) => api(`/api/tables/${table.id}`, { method: "PATCH", body: { active } })),
      );
      notifySuccess(
        active
          ? `${toChange.length} ${toChange.length === 1 ? "mesa ativada" : "mesas ativadas"}.`
          : `${toChange.length} ${toChange.length === 1 ? "mesa desativada" : "mesas desativadas"}.`,
      );
      await refresh();
    } catch (reason) {
      notifyError(reason instanceof ApiError ? reason.message : "Não foi possível atualizar as mesas.");
    } finally {
      setSaving(false);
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
  const visibleMenuCategories = menu ? visibleCategories(menu.categories) : [];
  const canAddDish = visibleMenuCategories.length > 0;
  const filteredMenuCategories = menu ? filterMenuCategories(menu.categories, menuSearch, menuStockFilter) : [];
  const menuIsEmpty = menu ? visibleMenuCategories.length === 0 : true;

  if (needsRestaurant) {
    return <RestaurantSetup onReady={() => undefined} />;
  }

  return (
    <>
    <DashboardShell
      brand={restaurant?.name ?? "Gestor"}
      brandHint="Gestor"
      brandLogoUrl={restaurant?.logoUrl}
      brandPrimaryColor={restaurant?.primaryColor}
      brandIcon={<Store className="size-4" />}
      items={navItems}
      activeId={section}
      onNavigate={(id) => setSection(id as Section)}
      breadcrumbs={[restaurant?.name?.trim() || "Gestor", currentSection.label]}
      title={currentSection.label}
      description={
        section === "qr" && restaurant
          ? `Ementa pública em /m/${restaurant.slug}`
          : currentSection.description
      }
      actions={
        section === "menu" && restaurant ? (
          <>
            <button
              type="button"
              className="dashboard-btn-secondary text-sm"
              onClick={() => window.open(venueUrl, "_blank", "noopener,noreferrer")}
            >
              <Eye className="size-4" aria-hidden />
              <span className="hidden sm:inline">Pré-visualizar ementa</span>
              <span className="sm:hidden">Pré-visualizar</span>
              <ExternalLink className="size-3.5 opacity-60" aria-hidden />
            </button>
            <button
              type="button"
              className="dashboard-btn-forest text-sm"
              disabled={!canAddDish || saving}
              title={canAddDish ? undefined : "Cria primeiro uma categoria para adicionar pratos."}
              onClick={() => setDraft(emptyDraft(visibleMenuCategories[0]?.id ?? ""))}
            >
              <Plus className="size-4" aria-hidden />
              Novo prato
            </button>
          </>
        ) : null
      }
      footer={
        <Link
          href="/kds"
          className="dashboard-nav-btn flex items-center gap-2 rounded-xl px-2.5 py-2 text-sm text-[rgba(244,247,242,0.9)]"
        >
          <ChefHat className="size-4" />
          Abrir KDS
        </Link>
      }
    >
      <div className="space-y-4">
          {section === "menu" && menu ? (
            <div className="space-y-4">
              <div className="dashboard-card rounded-2xl p-3">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  {!menuIsEmpty ? (
                    <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center">
                      <label className="relative min-w-0 flex-1">
                        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--ink-soft)]" aria-hidden />
                        <input
                          value={menuSearch}
                          onChange={(event) => setMenuSearch(event.target.value)}
                          placeholder="Pesquisar por nome do prato..."
                          className={`${menuField} w-full pl-9`}
                          aria-label="Pesquisar pratos"
                        />
                      </label>
                      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por disponibilidade">
                        {(
                          [
                            ["ALL", "Todos"],
                            ["IN_STOCK", "Em stock"],
                            ["SOLD_OUT", "Esgotados"],
                          ] as const
                        ).map(([id, label]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setMenuStockFilter(id)}
                            className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                              menuStockFilter === id
                                ? "bg-[var(--forest)] text-[var(--cream)]"
                                : "border border-[var(--dash-card-border)] bg-white text-[var(--ink-soft)] hover:bg-[var(--cream)]"
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm text-[var(--ink-soft)]">Cria a primeira categoria para começares a ementa.</p>
                  )}

                  <div className="shrink-0">
                    {categoryComposerOpen ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          autoFocus
                          value={categoryName}
                          onChange={(event) => setCategoryName(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") void createCategory();
                            if (event.key === "Escape") {
                              setCategoryComposerOpen(false);
                              setCategoryName("");
                            }
                          }}
                          placeholder="Nome da categoria"
                          className={`${menuField} min-w-[12rem] flex-1 sm:w-56`}
                        />
                        <button
                          type="button"
                          className="dashboard-btn-forest text-sm"
                          disabled={saving || categoryName.trim().length < 2}
                          onClick={() => void createCategory()}
                        >
                          Criar
                        </button>
                        <button
                          type="button"
                          className="dashboard-btn-secondary text-sm"
                          onClick={() => {
                            setCategoryComposerOpen(false);
                            setCategoryName("");
                          }}
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--forest)] bg-white px-3 py-2 text-sm font-semibold text-[var(--ink)] transition hover:bg-[var(--cream)]"
                        onClick={() => setCategoryComposerOpen(true)}
                      >
                        <Plus className="size-4" aria-hidden />
                        Nova categoria
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {menuIsEmpty ? (
                <div className="dashboard-menu-empty flex flex-col items-center justify-center gap-4 rounded-2xl px-6 py-14 text-center">
                  <div className="grid size-14 place-items-center rounded-2xl border border-[var(--dash-card-border)] bg-white text-[var(--ink)]">
                    <UtensilsCrossed className="size-6" aria-hidden />
                  </div>
                  <div className="max-w-md space-y-2">
                    <h2 className="display text-2xl text-[var(--ink)]">A tua ementa ainda está vazia</h2>
                    <p className="text-sm leading-relaxed text-[var(--ink-soft)]">
                      Começa por criar a primeira categoria — podes usar um dos atalhos em baixo ou o botão Nova categoria.
                    </p>
                  </div>
                  <div className="flex flex-wrap justify-center gap-2">
                    {MENU_QUICK_CATEGORIES.map((name) => (
                      <button
                        key={name}
                        type="button"
                        className="dashboard-pill"
                        disabled={saving}
                        onClick={() => void createCategory(name)}
                      >
                        + {name}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {!menuIsEmpty
                ? filteredMenuCategories.map((category) => {
                    const categoryIndex = visibleMenuCategories.findIndex((entry) => entry.id === category.id);
                    const fullCategory = visibleMenuCategories[categoryIndex] ?? category;
                    const dishCount = category.items.length;
                    const hasWindow = Boolean(fullCategory.availableFrom && fullCategory.availableUntil);
                    const scheduleOpen = scheduleCategoryId === fullCategory.id;
                    const renaming = editingCategoryId === fullCategory.id;

                    return (
                      <section
                        key={category.id}
                        className="dashboard-card overflow-hidden rounded-2xl shadow-sm"
                      >
                        <header className="flex flex-col gap-3 border-b border-[var(--dash-card-border)] bg-[#faf7f2] px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4">
                          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                            {renaming ? (
                              <input
                                autoFocus
                                defaultValue={fullCategory.name}
                                aria-label={`Nome de ${fullCategory.name}`}
                                className={`${menuField} max-w-xs min-w-[10rem]`}
                                onBlur={(event) => {
                                  void renameCategory(fullCategory, event.target.value);
                                  setEditingCategoryId(null);
                                }}
                                onKeyDown={(event) => {
                                  if (event.key === "Enter") {
                                    event.currentTarget.blur();
                                  }
                                  if (event.key === "Escape") setEditingCategoryId(null);
                                }}
                              />
                            ) : (
                              <div className="flex min-w-0 items-center gap-1.5">
                                <h2 className="display truncate text-xl text-[var(--ink)]">{fullCategory.name}</h2>
                                <button
                                  type="button"
                                  className="grid size-7 place-items-center rounded-lg text-[var(--ink-soft)] transition hover:bg-white hover:text-[var(--ink)]"
                                  aria-label={`Editar nome de ${fullCategory.name}`}
                                  title="Editar nome"
                                  onClick={() => setEditingCategoryId(fullCategory.id)}
                                >
                                  <Pencil className="size-3.5" />
                                </button>
                              </div>
                            )}
                            <span className="rounded-full border border-[var(--dash-card-border)] bg-white px-2 py-0.5 text-[11px] font-medium text-[var(--ink-soft)]">
                              {dishCount} {dishCount === 1 ? "prato" : "pratos"}
                            </span>

                            <div data-category-window className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--dash-card-border)] bg-white px-2.5 py-1 text-[11px] font-medium text-[var(--ink-soft)] transition hover:bg-[var(--cream)] hover:text-[var(--ink)]"
                                onClick={() =>
                                  setScheduleCategoryId((current) => (current === fullCategory.id ? null : fullCategory.id))
                                }
                              >
                                <Clock className="size-3.5" aria-hidden />
                                {hasWindow
                                  ? `${fullCategory.availableFrom} – ${fullCategory.availableUntil}`
                                  : "Sempre disponível"}
                              </button>
                              {scheduleOpen ? (
                                <div className="flex flex-wrap items-center gap-2">
                                  <label className="flex items-center gap-1.5 text-[11px] text-[var(--ink-soft)]">
                                    Início
                                    <input
                                      type="time"
                                      aria-label={`Início de ${fullCategory.name}`}
                                      defaultValue={fullCategory.availableFrom ?? ""}
                                      key={`${fullCategory.id}-from-${fullCategory.availableFrom ?? ""}`}
                                      onBlur={(event) => {
                                        const root = event.currentTarget.closest("[data-category-window]");
                                        const until =
                                          (root?.querySelector("input[data-window='until']") as HTMLInputElement | null)?.value ??
                                          "";
                                        void saveCategoryWindow(fullCategory, event.target.value, until);
                                      }}
                                      className={`${menuField} w-[7.25rem]`}
                                    />
                                  </label>
                                  <label className="flex items-center gap-1.5 text-[11px] text-[var(--ink-soft)]">
                                    Fim
                                    <input
                                      type="time"
                                      data-window="until"
                                      aria-label={`Fim de ${fullCategory.name}`}
                                      defaultValue={fullCategory.availableUntil ?? ""}
                                      key={`${fullCategory.id}-until-${fullCategory.availableUntil ?? ""}`}
                                      onBlur={(event) => {
                                        const root = event.currentTarget.closest("[data-category-window]");
                                        const from =
                                          (
                                            root?.querySelector(
                                              "input[type='time']:not([data-window='until'])",
                                            ) as HTMLInputElement | null
                                          )?.value ?? "";
                                        void saveCategoryWindow(fullCategory, from, event.target.value);
                                      }}
                                      className={`${menuField} w-[7.25rem]`}
                                    />
                                  </label>
                                  {hasWindow ? (
                                    <button
                                      type="button"
                                      className="text-[11px] font-medium text-[var(--ink-soft)] underline-offset-2 hover:underline"
                                      onClick={() => void saveCategoryWindow(fullCategory, "", "")}
                                    >
                                      Limpar
                                    </button>
                                  ) : null}
                                </div>
                              ) : null}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1 sm:justify-end">
                            <IconAction
                              label="Subir categoria"
                              disabled={categoryIndex === 0 || saving}
                              onClick={() => void moveCategory(categoryIndex, -1)}
                              tone="light"
                            >
                              <ArrowUp className="size-3.5" />
                            </IconAction>
                            <IconAction
                              label="Descer categoria"
                              disabled={categoryIndex === visibleMenuCategories.length - 1 || saving}
                              onClick={() => void moveCategory(categoryIndex, 1)}
                              tone="light"
                            >
                              <ArrowDown className="size-3.5" />
                            </IconAction>
                            <RowMenu variant="dashboard">
                              <MenuAction
                                variant="dashboard"
                                tone="slate"
                                onClick={() => setEditingCategoryId(fullCategory.id)}
                              >
                                Editar nome
                              </MenuAction>
                              <MenuDivider variant="dashboard" />
                              <MenuAction
                                variant="dashboard"
                                tone="rose"
                                disabled={saving}
                                onClick={() => setPendingHide({ kind: "category", category: fullCategory })}
                              >
                                Ocultar categoria
                              </MenuAction>
                            </RowMenu>
                          </div>
                        </header>

                        <div className="divide-y divide-[rgba(16,36,28,0.08)] bg-white">
                          {category.items.length === 0 ? (
                            <div className="flex flex-col items-start gap-2 px-4 py-6 sm:flex-row sm:items-center sm:justify-between">
                              <p className="text-sm text-[var(--ink-soft)]">Sem pratos nesta categoria.</p>
                              <button
                                type="button"
                                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--forest)] hover:underline"
                                onClick={() => setDraft(emptyDraft(fullCategory.id))}
                              >
                                <Plus className="size-4" aria-hidden />
                                Adicionar prato a {fullCategory.name}
                              </button>
                            </div>
                          ) : (
                            category.items.map((item) => {
                              const itemIndex = fullCategory.items.findIndex((entry) => entry.id === item.id);
                              const hasSuggestion = (item.suggestions?.length ?? 0) > 0;
                              return (
                                <article
                                  key={item.id}
                                  className="flex flex-col gap-3 px-3 py-3 sm:flex-row sm:items-center sm:gap-4 sm:px-4"
                                >
                                  <DishThumb item={item} light size="sm" />
                                  <div className="min-w-0 flex-1">
                                    <h3 className="text-sm font-semibold leading-snug text-[var(--ink)]">{item.name}</h3>
                                    {item.description ? (
                                      <p className="mt-0.5 line-clamp-2 text-sm leading-snug text-[var(--ink-soft)]">
                                        {item.description}
                                      </p>
                                    ) : null}
                                    {item.isVegan ||
                                    item.isGlutenFree ||
                                    item.soldOut ||
                                    item.stockCount != null ||
                                    hasSuggestion ? (
                                      <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px]">
                                        {item.isVegan ? (
                                          <span className="rounded-full bg-[var(--cream)] px-2 py-0.5 text-[var(--ink-soft)]">
                                            🌱 Vegetariano
                                          </span>
                                        ) : null}
                                        {item.isGlutenFree ? (
                                          <span className="rounded-full bg-[var(--cream)] px-2 py-0.5 text-[var(--ink-soft)]">
                                            Sem glúten
                                          </span>
                                        ) : null}
                                        {item.stockCount != null ? (
                                          <span className="rounded-full bg-[var(--cream)] px-2 py-0.5 text-[var(--ink-soft)]">
                                            Stock: {item.stockCount} un.
                                          </span>
                                        ) : null}
                                        {hasSuggestion ? (
                                          <span className="rounded-full bg-[var(--cream)] px-2 py-0.5 text-[var(--ink-soft)]">
                                            Sugestão associada
                                          </span>
                                        ) : null}
                                        {item.soldOut ? (
                                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-900">Esgotado</span>
                                        ) : null}
                                      </div>
                                    ) : null}
                                  </div>
                                  <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:justify-end">
                                    <span className="text-sm font-semibold tabular-nums text-[var(--forest)]">
                                      {money(item.price)}
                                    </span>
                                    <Switch
                                      checked={!item.soldOut}
                                      label={item.soldOut ? "Esgotado" : "Em stock"}
                                      onClick={() => void toggleSoldOut(item)}
                                      tone="light"
                                    />
                                    <IconAction
                                      label="Editar"
                                      tone="light"
                                      onClick={() =>
                                        setDraft({
                                          mode: "edit",
                                          itemId: item.id,
                                          categoryId: fullCategory.id,
                                          name: item.name,
                                          description: item.description ?? "",
                                          price: String(item.price),
                                          imageUrl: item.imageUrl ?? "",
                                          isVegan: item.isVegan,
                                          isGlutenFree: item.isGlutenFree,
                                          stockCount: item.stockCount == null ? "" : String(item.stockCount),
                                          pairId:
                                            item.suggestions?.find((entry) => entry.kind === "PAIR")?.suggestedItemId ?? "",
                                          extraId:
                                            item.suggestions?.find((entry) => entry.kind === "EXTRA")?.suggestedItemId ?? "",
                                        })
                                      }
                                    >
                                      <Pencil className="size-3.5" />
                                    </IconAction>
                                    <IconAction
                                      label="Subir"
                                      disabled={itemIndex <= 0 || saving}
                                      onClick={() => void moveItem(fullCategory, itemIndex, -1)}
                                      tone="light"
                                    >
                                      <ArrowUp className="size-3.5" />
                                    </IconAction>
                                    <IconAction
                                      label="Descer"
                                      disabled={itemIndex < 0 || itemIndex === fullCategory.items.length - 1 || saving}
                                      onClick={() => void moveItem(fullCategory, itemIndex, 1)}
                                      tone="light"
                                    >
                                      <ArrowDown className="size-3.5" />
                                    </IconAction>
                                    <IconAction
                                      label="Ocultar prato"
                                      disabled={saving}
                                      tone="light"
                                      onClick={() =>
                                        setPendingHide({
                                          kind: "item",
                                          categoryId: fullCategory.id,
                                          categoryName: fullCategory.name,
                                          item,
                                        })
                                      }
                                    >
                                      <Trash2 className="size-3.5" />
                                    </IconAction>
                                  </div>
                                </article>
                              );
                            })
                          )}
                        </div>
                      </section>
                    );
                  })
                : null}

              {!menuIsEmpty && filteredMenuCategories.length === 0 ? (
                <p className="px-1 py-6 text-sm text-[var(--ink-soft)]">Nenhum prato corresponde à pesquisa ou aos filtros.</p>
              ) : null}

              {hiddenEntries(menu.categories).length > 0 ? (
                <div className="dashboard-card space-y-2 rounded-2xl p-4">
                  <h2 className="text-sm uppercase tracking-wide text-[var(--ink-soft)]">Ocultos no menu público</h2>
                  {hiddenEntries(menu.categories).map((entry) => (
                    <div
                      key={entry.kind === "category" ? entry.category.id : entry.item.id}
                      className="flex items-center justify-between gap-2 text-sm"
                    >
                      <span>
                        {entry.kind === "category" ? entry.category.name : `${entry.item.name} · ${entry.categoryName}`}
                      </span>
                      <button
                        type="button"
                        className="dashboard-btn-secondary px-3 py-1 text-xs"
                        disabled={saving}
                        onClick={() => void restoreHidden(entry)}
                      >
                        Repor
                      </button>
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
              onSetTablesActive={(targetTables, active) => void setTablesActive(targetTables, active)}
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
              view={orderView}
              onView={setOrderView}
              statusFilter={orderStatusFilter}
              onStatusFilter={setOrderStatusFilter}
              statusCounts={orderStatusCounts}
              orders={listedOrders}
              loading={listedQuery.isPending}
              onOpen={(id) => void openOrder(id)}
            />
          ) : null}

          {section === "analytics" ? (
            <div className="space-y-5">
              <div className="flex flex-wrap gap-2">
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
                    className={`dashboard-pill ${salesRange === id ? "!border-[var(--forest)] !bg-[var(--forest)] !text-[var(--cream)]" : ""}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <section className="grid gap-3 sm:grid-cols-3">
                <KpiCard
                  emphasis
                  label={salesRange === "today" ? "Vendas do dia" : salesRange === "week" ? "Vendas em 7 dias" : "Vendas do mês"}
                  value={money(salesQuery.data?.sales ?? 0)}
                  trend={{
                    label: `${salesQuery.data?.orders ?? 0} ${(salesQuery.data?.orders ?? 0) === 1 ? "pedido" : "pedidos"}`,
                    tone: (salesQuery.data?.orders ?? 0) > 0 ? "up" : "flat",
                  }}
                />
                <KpiCard
                  emphasis
                  label="Ticket médio"
                  value={money(salesQuery.data?.averageTicket ?? 0)}
                  trend={{ label: "No período", tone: "flat" }}
                />
                <KpiCard
                  emphasis
                  label="Em curso"
                  value={String(salesQuery.data?.inProgress ?? 0)}
                  trend={{ label: `${salesQuery.data?.delivered ?? 0} entregues`, tone: "flat" }}
                />
              </section>
              <section className="dashboard-card flex flex-wrap rounded-xl px-2 py-1">
                {(["PENDING", "PREPARING", "READY", "DELIVERED"] as const).map((status) => (
                  <KpiStripItem key={status} label={STATUS_LABEL[status]} value={salesQuery.data?.byStatus[status] ?? 0} />
                ))}
              </section>
              {salesRange !== "today" && (salesQuery.data?.days.length ?? 0) > 0 ? (
                <section>
                  <h2 className="mb-3 text-sm font-semibold text-[var(--ink)]">Por dia</h2>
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
                <h2 className="mb-3 text-sm font-semibold text-[var(--ink)]">Pratos mais vendidos</h2>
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
        <SheetContent
          side="right"
          className="dashboard-drawer !bg-[#faf7f2] !text-[#122b22] flex h-full max-h-dvh w-full flex-col overflow-hidden border-[rgba(31,61,50,0.14)] p-0 shadow-2xl sm:!max-w-xl"
        >
          {draft ? (
            <>
              <SheetHeader className="shrink-0 border-b border-[rgba(31,61,50,0.12)] bg-white px-6 py-5 text-left">
                <SheetTitle className="!text-xl !font-semibold !tracking-tight !text-[#122b22]">
                  {draft.mode === "create" ? "Novo prato" : "Editar prato"}
                </SheetTitle>
                <SheetDescription className="!text-[#3d5246]">
                  Nome, preço, alergénios, stock e sugestões no menu.
                </SheetDescription>
              </SheetHeader>

              <div className="min-h-0 flex-1 overflow-y-auto bg-[#faf7f2] px-6 py-5">
                <div className="flex flex-col gap-4">
                  <DashField label="Nome do prato">
                    <input
                      className={dashControl}
                      value={draft.name}
                      onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                    />
                  </DashField>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <DashField label="Categoria">
                      <select
                        className={dashControl}
                        value={draft.categoryId}
                        onChange={(event) => setDraft({ ...draft, categoryId: event.target.value })}
                      >
                        {visibleCategories(menu?.categories ?? []).map((category) => (
                          <option key={category.id} value={category.id}>
                            {category.name}
                          </option>
                        ))}
                      </select>
                    </DashField>
                    <DashField label="Preço (€)">
                      <div className="relative">
                        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium text-[#3d5246]">
                          €
                        </span>
                        <input
                          className={`${dashControl} pl-8`}
                          inputMode="decimal"
                          placeholder="0,00"
                          value={draft.price}
                          onChange={(event) => setDraft({ ...draft, price: event.target.value })}
                        />
                      </div>
                    </DashField>
                  </div>

                  <DashField label="Descrição">
                    <textarea
                      className={dashTextarea}
                      rows={2}
                      placeholder="Ingredientes principais, confeção ou notas para o cliente..."
                      value={draft.description}
                      onChange={(event) => setDraft({ ...draft, description: event.target.value })}
                    />
                  </DashField>

                  <ImageField
                    variant="dashboard"
                    label="Fotografia"
                    kind="dish"
                    value={draft.imageUrl}
                    onChange={(imageUrl) => setDraft({ ...draft, imageUrl })}
                  />

                  <p className="text-sm font-medium text-[#122b22]">Restrições alimentares</p>
                  <div className="grid grid-cols-2 gap-3">
                    <DietChip
                      active={draft.isVegan}
                      onClick={() => setDraft({ ...draft, isVegan: !draft.isVegan })}
                    >
                      Vegetariano
                    </DietChip>
                    <DietChip
                      active={draft.isGlutenFree}
                      onClick={() => setDraft({ ...draft, isGlutenFree: !draft.isGlutenFree })}
                    >
                      Sem glúten
                    </DietChip>
                  </div>

                  <div>
                    <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#3d5246]">
                      Stock e sugestões na ementa
                    </h3>
                    <div className="mt-3 flex flex-col gap-4">
                      <DashField label="Unidades em stock">
                        <input
                          className={dashControl}
                          inputMode="numeric"
                          value={draft.stockCount}
                          placeholder="Ilimitado"
                          onChange={(event) => setDraft({ ...draft, stockCount: event.target.value.replace(/[^\d]/g, "") })}
                        />
                      </DashField>
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <DashField label="Combina com">
                          <select
                            className={dashControl}
                            value={draft.pairId}
                            onChange={(event) => setDraft({ ...draft, pairId: event.target.value })}
                          >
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
                        </DashField>
                        <DashField label="Extra">
                          <select
                            className={dashControl}
                            value={draft.extraId}
                            onChange={(event) => setDraft({ ...draft, extraId: event.target.value })}
                          >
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
                        </DashField>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <SheetFooter className="sticky bottom-0 mt-0 flex shrink-0 flex-row justify-end gap-3 border-t border-[rgba(31,61,50,0.12)] bg-white px-6 py-4">
                <button
                  type="button"
                  className="inline-flex min-w-[6.5rem] items-center justify-center rounded-xl border border-[rgba(31,61,50,0.18)] bg-white px-4 py-2.5 text-sm font-semibold text-[#122b22] transition hover:bg-[#f5f0e6]"
                  onClick={() => setDraft(null)}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="inline-flex min-w-[8.5rem] items-center justify-center rounded-xl bg-[#1f3d32] px-4 py-2.5 text-sm font-semibold text-[#faf7f2] transition hover:opacity-92 disabled:cursor-not-allowed disabled:opacity-45"
                  disabled={saving}
                  onClick={() => void saveDraft()}
                >
                  <SubmitLabel loading={saving} idle="Guardar prato" busy="A gravar…" />
                </button>
              </SheetFooter>
            </>
          ) : null}
        </SheetContent>
      </Sheet>

      <Dialog open={selectedOrder !== null} onOpenChange={(open) => { if (!open) setSelectedOrder(null); }}>
        <DialogContent className="dashboard-surface border-[var(--dash-card-border)] bg-white text-[var(--ink)] ring-[var(--dash-card-border)] sm:max-w-md">
          {selectedOrder ? (
            <>
              <DialogHeader>
                <DialogTitle>Mesa {selectedOrder.table.number}</DialogTitle>
                <DialogDescription>
                  {STATUS_LABEL[selectedOrder.status]} · {money(selectedOrder.totalAmount)}
                </DialogDescription>
              </DialogHeader>
              <ul className="space-y-1 text-sm text-[var(--ink)]">
                {selectedOrder.items.map((item, index) => (
                  <li key={`${selectedOrder.id}-${index}`}>
                    {item.quantity}× {item.name}
                    {item.notes ? <span className="text-[var(--ink-soft)]"> — {item.notes}</span> : null}
                  </li>
                ))}
              </ul>
              {selectedOrder.notes ? <p className="text-sm italic text-[var(--ink-soft)]">{selectedOrder.notes}</p> : null}
              {NEXT_STATUS[selectedOrder.status] ? (
                <DialogFooter>
                  <button
                    type="button"
                    className="dashboard-btn-forest text-sm"
                    disabled={saving}
                    onClick={() => void advanceOrder(selectedOrder)}
                  >
                    <SubmitLabel
                      loading={saving}
                      idle={`Avançar para ${STATUS_LABEL[NEXT_STATUS[selectedOrder.status] ?? "DELIVERED"]}`}
                      busy="A atualizar…"
                    />
                  </button>
                </DialogFooter>
              ) : null}
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog
        open={pendingHide !== null}
        onOpenChange={(open) => {
          if (!open) setPendingHide(null);
        }}
      >
        <DialogContent className="sm:max-w-md" showCloseButton={false}>
          {pendingHide ? (
            <>
              <DialogHeader>
                <DialogTitle>
                  {pendingHide.kind === "category"
                    ? `Ocultar categoria “${pendingHide.category.name}”`
                    : `Ocultar “${pendingHide.item.name}”`}
                </DialogTitle>
                <DialogDescription>
                  {pendingHide.kind === "category"
                    ? "Esta categoria e os seus pratos deixam de aparecer na ementa pública. Podes repô-la quando quiseres."
                    : "Este prato deixa de aparecer na ementa pública. Podes repô-lo mais tarde na secção de itens ocultos."}
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <button type="button" className="dashboard-btn-secondary text-sm" onClick={() => setPendingHide(null)}>
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    const target = pendingHide;
                    setPendingHide(null);
                    if (target.kind === "category") void hideCategory(target.category);
                    else void hideItem(target.item);
                  }}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-rose-700 px-4 text-sm font-semibold text-white transition hover:bg-rose-800 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <SubmitLabel
                    loading={saving}
                    idle={pendingHide.kind === "category" ? "Ocultar categoria" : "Ocultar prato"}
                    busy="A ocultar…"
                  />
                </button>
              </DialogFooter>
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
        <DialogContent className="dashboard-surface border-[var(--dash-card-border)] bg-white text-[var(--ink)] ring-[var(--dash-card-border)] sm:max-w-md">
          {qrTable && restaurant ? (
            <>
              <DialogHeader>
                <DialogTitle>Mesa {qrTable.number}</DialogTitle>
                <DialogDescription>QR desta mesa para o menu público.</DialogDescription>
              </DialogHeader>
              <QrCard
                table={qrTable}
                restaurantName={restaurant.name}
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
  view,
  onView,
  statusFilter,
  onStatusFilter,
  statusCounts,
  orders,
  loading,
  onOpen,
}: {
  live: "connecting" | "live" | "offline";
  view: "kanban" | "list";
  onView: (value: "kanban" | "list") => void;
  statusFilter: OrderFilter;
  onStatusFilter: (value: OrderFilter) => void;
  statusCounts: Record<OrderFilter, number>;
  orders: KitchenOrder[];
  loading: boolean;
  onOpen: (id: string) => void;
}) {
  const now = useNow();
  const columns: KitchenOrder["status"][] = ["PENDING", "PREPARING", "READY", "DELIVERED"];
  const liveLabel = live === "live" ? "Em direto" : live === "connecting" ? "A ligar…" : "Offline";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <span
          className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
            live === "live"
              ? "border-emerald-600/25 bg-emerald-50 text-emerald-900"
              : "border-[var(--dash-card-border)] bg-white text-[var(--ink-soft)]"
          }`}
        >
          <span
            className={`size-2 rounded-full ${live === "live" ? "dashboard-live-dot bg-emerald-500" : live === "connecting" ? "bg-amber-400" : "bg-[var(--ink-soft)]/40"}`}
          />
          {liveLabel}
        </span>
        <div className="hidden h-6 w-px bg-[var(--dash-card-border)] sm:block" aria-hidden />
        <div className="inline-flex rounded-lg border border-[var(--dash-card-border)] bg-white p-0.5">
          {(
            [
              ["kanban", "Kanban"],
              ["list", "Lista"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => onView(id)}
              className={`rounded-md px-3 py-1 text-xs font-semibold transition ${
                view === id ? "bg-[var(--forest)] text-[var(--cream)]" : "text-[var(--ink-soft)] hover:text-[var(--ink)]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {view === "list" ? (
          <>
            <div className="hidden h-6 w-px bg-[var(--dash-card-border)] md:block" aria-hidden />
            <div className="flex flex-wrap items-center gap-1.5">
              {(["ALL", ...columns] as const).map((status) => (
                <FilterChip
                  key={status}
                  active={statusFilter === status}
                  count={statusCounts[status]}
                  onClick={() => onStatusFilter(status)}
                >
                  {status === "ALL" ? "Todos" : STATUS_LABEL[status]}
                </FilterChip>
              ))}
            </div>
          </>
        ) : null}
      </div>

      {loading ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="dashboard-card h-40 animate-pulse rounded-xl" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <EmptyState icon={UtensilsCrossed} title="Ainda não há pedidos" description="Os pedidos de hoje aparecem aqui em tempo real." />
      ) : view === "kanban" ? (
        <div className="grid gap-3 xl:grid-cols-4">
          {columns.map((status) => {
            const columnOrders = orders.filter((order) => order.status === status);
            return (
              <section key={status} className="dashboard-card min-h-48 rounded-xl p-2">
                <div className="mb-2 flex items-center justify-between px-1">
                  <StatusBadge tone={orderTone(status)}>{STATUS_LABEL[status]}</StatusBadge>
                  <span className="tabular-nums text-xs text-[var(--ink-soft)]">{columnOrders.length}</span>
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
      className={`w-full rounded-xl border p-3 text-left transition hover:border-[var(--forest)]/35 ${
        urgent ? "border-amber-400/50 bg-amber-50" : "border-[var(--dash-card-border)] bg-white"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-[var(--ink)]">Mesa {order.table.number}</p>
          <p className="mt-0.5 text-[11px] text-[var(--ink-soft)]">{order.items.length} itens</p>
        </div>
        <StatusBadge tone={orderTone(order.status)}>{STATUS_LABEL[order.status]}</StatusBadge>
      </div>
      <div className="mt-3 flex items-end justify-between gap-2">
        <p className={`text-xs font-medium tabular-nums ${urgent ? "text-amber-800" : "text-[var(--ink-soft)]"}`}>{wait}</p>
        <p className="text-sm font-semibold tabular-nums text-[var(--ink)]">{money(order.totalAmount)}</p>
      </div>
    </button>
  );
}

function extractHost(url: string) {
  if (!url) return "";
  try {
    return new URL(url).host;
  } catch {
    return "";
  }
}

function escapeHtml(text: string) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function openQrPrintWindow({
  title,
  restaurantName,
  publicPath,
  items,
}: {
  title: string;
  restaurantName: string;
  publicPath: string;
  items: Array<{ label: string; subtitle?: string; dataUrl: string }>;
}) {
  const popup = window.open("", "_blank", "noopener,noreferrer,width=780,height=900");
  if (!popup) {
    notifyError("Permite pop-ups para imprimir os QR.");
    return;
  }
  const safeName = escapeHtml(restaurantName);
  const safePath = escapeHtml(publicPath);
  const single = items.length === 1;
  const cardsHtml = items
    .map(
      (item) => `
      <div class="card">
        <p class="venue">${safeName}</p>
        <img src="${item.dataUrl}" alt="${escapeHtml(item.label)}" />
        <p class="label">${escapeHtml(item.label)}</p>
        ${item.subtitle ? `<p class="sub">${escapeHtml(item.subtitle)}</p>` : `<p class="sub">${safePath}</p>`}
      </div>`,
    )
    .join("");

  popup.document.write(`<!doctype html>
<html lang="pt">
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(title)}</title>
    <style>
      * { box-sizing: border-box; }
      body {
        margin: 0;
        padding: 24px;
        font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        color: #122b22;
        background: #ffffff;
      }
      .grid {
        display: grid;
        grid-template-columns: ${single ? "1fr" : "repeat(2, minmax(0, 1fr))"};
        gap: 20px;
        max-width: ${single ? "420px" : "760px"};
        margin: 0 auto;
      }
      .card {
        border: 1px solid #d9d4c7;
        border-radius: 16px;
        padding: 22px 18px;
        text-align: center;
        break-inside: avoid;
        page-break-inside: avoid;
      }
      .venue {
        margin: 0 0 12px;
        font-size: 13px;
        font-weight: 600;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        color: #3d5246;
      }
      img {
        display: block;
        width: ${single ? "280px" : "210px"};
        height: ${single ? "280px" : "210px"};
        margin: 0 auto;
      }
      .label {
        margin: 14px 0 4px;
        font-size: 20px;
        font-weight: 700;
      }
      .sub {
        margin: 0;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 11px;
        color: #5b6d63;
      }
      @media print {
        body { padding: 10mm; }
        .grid { gap: 12mm; }
      }
    </style>
  </head>
  <body>
    <div class="grid">${cardsHtml}</div>
  </body>
</html>`);
  popup.document.close();
  popup.focus();
  popup.print();
}

const TABLE_QUICK_COUNTS = ["5", "10", "15", "20"] as const;

function QrSection({
  restaurant,
  tables,
  venueUrl,
  tableCount,
  saving,
  onTableCount,
  onCreateTables,
  onToggleTable,
  onSetTablesActive,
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
  onSetTablesActive: (targetTables: DiningTable[], active: boolean) => void;
  onPreview: (table: DiningTable) => void;
}) {
  const [venueQrUrl, setVenueQrUrl] = useState<string | null>(null);
  const [tableFilter, setTableFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");
  const tableQrUrlsRef = useRef<Record<string, string>>({});
  const publicPath = `/m/${restaurant.slug}`;
  const host = extractHost(venueUrl);

  const activeTables = tables.filter((table) => table.active);
  const inactiveTables = tables.filter((table) => !table.active);
  const effectiveFilter =
    (tableFilter === "INACTIVE" && inactiveTables.length === 0) ||
    (tableFilter === "ACTIVE" && activeTables.length === 0)
      ? "ALL"
      : tableFilter;
  const visibleTables =
    effectiveFilter === "ACTIVE" ? activeTables : effectiveFilter === "INACTIVE" ? inactiveTables : tables;

  function copyVenueLink() {
    if (!venueUrl) return;
    void navigator.clipboard.writeText(venueUrl).then(
      () => notifySuccess("Link do restaurante copiado."),
      () => notifyError("Não foi possível copiar o link."),
    );
  }

  function downloadVenueQr() {
    if (!venueQrUrl) {
      notifyError("O QR ainda está a gerar.");
      return;
    }
    const link = document.createElement("a");
    link.href = venueQrUrl;
    link.download = `${restaurant.slug}-entrada.png`;
    link.click();
    notifySuccess("PNG descarregado.");
  }

  function printVenueQr() {
    if (!venueQrUrl) {
      notifyError("O QR ainda está a gerar.");
      return;
    }
    openQrPrintWindow({
      title: `QR Entrada — ${restaurant.name}`,
      restaurantName: restaurant.name,
      publicPath,
      items: [{ label: "Ementa digital", subtitle: "Entrada / balcão", dataUrl: venueQrUrl }],
    });
  }

  function printBatchTables() {
    const targets = activeTables.length > 0 ? activeTables : tables;
    const sorted = [...targets].sort((a, b) => a.number - b.number);
    const items = sorted
      .map((table) => {
        const dataUrl = tableQrUrlsRef.current[table.id];
        return dataUrl ? { label: `Mesa ${table.number}`, dataUrl } : null;
      })
      .filter((entry): entry is { label: string; dataUrl: string } => entry !== null);

    if (items.length === 0) {
      notifyError("Os QR ainda estão a gerar. Tenta novamente dentro de instantes.");
      return;
    }
    openQrPrintWindow({
      title: `QR das Mesas — ${restaurant.name}`,
      restaurantName: restaurant.name,
      publicPath,
      items,
    });
  }

  return (
    <div className="space-y-4">
      <article className="dashboard-card overflow-hidden rounded-2xl">
        <div className="flex flex-col gap-5 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-full bg-[#1f3d32]/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--forest)]">
                Passo 1
              </span>
              <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--ink-soft)]">
                Entrada / balcão
              </p>
            </div>

            <div className="mt-2.5 flex items-center gap-3">
              <EstablishmentLogo
                name={restaurant.name}
                logoUrl={restaurant.logoUrl}
                size="lg"
                rounded="xl"
                primaryColor={restaurant.primaryColor}
              />
              <div className="min-w-0">
                <h2 className="display text-2xl text-[var(--ink)]">QR do estabelecimento</h2>
                <p className="mt-0.5 truncate text-sm text-[var(--ink-soft)]">
                  Um código geral para colocar na entrada ou no balcão (sem mesa associada).
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--dash-card-border)] bg-[#faf7f2] px-3.5 py-2.5">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-soft)]">
                  Link do restaurante
                </p>
                <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className="truncate font-mono text-sm font-semibold text-[var(--ink)]">{publicPath}</span>
                  {host ? <span className="font-mono text-[11px] text-[var(--ink-soft)]/75">{host}</span> : null}
                </div>
              </div>
              <button
                type="button"
                onClick={copyVenueLink}
                disabled={!venueUrl}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--ink-soft)] transition hover:bg-black/5 hover:text-[var(--ink)] disabled:opacity-40"
              >
                <ClipboardCopy className="size-3.5" aria-hidden />
                Copiar
              </button>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="dashboard-btn-forest text-sm"
                onClick={downloadVenueQr}
                disabled={!venueQrUrl}
              >
                <Download className="size-4" aria-hidden />
                Descarregar PNG
              </button>
              <button
                type="button"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-[var(--ink)] transition hover:bg-[#faf7f2] disabled:opacity-40"
                onClick={printVenueQr}
                disabled={!venueQrUrl}
              >
                <Printer className="size-4 text-[var(--ink-soft)]" aria-hidden />
                Imprimir
              </button>
              <button
                type="button"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-[var(--ink-soft)] transition hover:bg-[#faf7f2] hover:text-[var(--ink)] disabled:opacity-40"
                onClick={() => window.open(venueUrl, "_blank", "noopener,noreferrer")}
                disabled={!venueUrl}
              >
                <ExternalLink className="size-4" aria-hidden />
                Abrir ementa
              </button>
            </div>
          </div>

          {venueUrl ? (
            <div className="mx-auto shrink-0 lg:mx-0">
              <QrImage
                value={venueUrl}
                caption={`QR de ${restaurant.name}`}
                fgColor={restaurant.primaryColor}
                accentColor={restaurant.accentColor}
                logoUrl={restaurant.logoUrl}
                displaySize={184}
                onReady={setVenueQrUrl}
              />
            </div>
          ) : null}
        </div>
      </article>

      <article className="dashboard-card overflow-hidden rounded-2xl">
        <div className="flex flex-col gap-3 border-b border-[var(--dash-card-border)] bg-[#faf7f2] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-full bg-[#1f3d32]/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--forest)]">
                Passo 2
              </span>
              <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--ink-soft)]">
                Uma mesa = um QR
              </p>
            </div>
            <h2 className="display mt-1.5 text-xl text-[var(--ink)]">
              {tables.length === 0 ? "Preparar o salão" : "QR das mesas"}
            </h2>
            <p className="mt-0.5 max-w-xl text-sm text-[var(--ink-soft)]">
              {tables.length === 0
                ? "Cada mesa recebe o seu código. Quando o cliente pede, a cozinha vê o número certo."
                : `${tables.length} ${tables.length === 1 ? "mesa configurada" : "mesas configuradas"} · ${activeTables.length} ${activeTables.length === 1 ? "ativa" : "ativas"}${inactiveTables.length > 0 ? ` · ${inactiveTables.length} ${inactiveTables.length === 1 ? "inativa" : "inativas"}` : ""}.`}
            </p>
          </div>

          {tables.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="dashboard-btn-forest text-sm"
                onClick={printBatchTables}
              >
                <Printer className="size-4" aria-hidden />
                {activeTables.length > 0 && inactiveTables.length > 0
                  ? `Imprimir ativas (${activeTables.length})`
                  : `Imprimir todas (${tables.length})`}
              </button>
            </div>
          ) : null}
        </div>

        <div className="p-4 sm:p-5">
          {tables.length === 0 ? (
            <div className="flex flex-col gap-4 rounded-xl border border-dashed border-[var(--dash-card-border)] bg-[#faf7f2]/70 p-4 sm:p-5">
              <div className="flex items-start gap-3">
                <div className="grid size-10 shrink-0 place-items-center rounded-xl border border-[var(--dash-card-border)] bg-white text-[var(--forest)]">
                  <QrCode className="size-5" aria-hidden />
                </div>
                <div>
                  <p className="text-sm font-semibold text-[var(--ink)]">Começar pelas mesas do salão</p>
                  <p className="mt-0.5 text-sm text-[var(--ink-soft)]">
                    Escolhe quantas mesas tens para gerar os códigos da Mesa 1 em diante, prontos a imprimir.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {TABLE_QUICK_COUNTS.map((preset) => {
                  const selected = tableCount === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => onTableCount(preset)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                        selected
                          ? "border-[#1f3d32] bg-[#1f3d32] text-[#faf7f2]"
                          : "border-[var(--dash-card-border)] bg-white text-[var(--ink)] hover:bg-[#f5f0e6]"
                      }`}
                    >
                      {preset} mesas
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <label className="block min-w-0 text-sm sm:w-36">
                  <span className="mb-1.5 block text-xs font-medium text-[var(--ink-soft)]">Quantas mesas</span>
                  <input
                    className={`${menuField} w-full`}
                    inputMode="numeric"
                    value={tableCount}
                    onChange={(event) => onTableCount(event.target.value.replace(/\D/g, ""))}
                  />
                </label>
                <button
                  type="button"
                  className="dashboard-btn-forest h-10 w-full text-sm sm:w-auto"
                  disabled={saving || !tableCount || Number(tableCount) < 1}
                  onClick={onCreateTables}
                >
                  <SubmitLabel loading={saving} idle="Criar mesas e gerar QR" busy="A criar…" />
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-col gap-3 rounded-xl border border-[var(--dash-card-border)] bg-[#faf7f2]/70 px-3.5 py-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-wrap items-center gap-1.5">
                  <FilterChip active={effectiveFilter === "ALL"} onClick={() => setTableFilter("ALL")}>
                    Todas ({tables.length})
                  </FilterChip>
                  <FilterChip active={effectiveFilter === "ACTIVE"} onClick={() => setTableFilter("ACTIVE")}>
                    Ativas ({activeTables.length})
                  </FilterChip>
                  {inactiveTables.length > 0 ? (
                    <FilterChip active={effectiveFilter === "INACTIVE"} onClick={() => setTableFilter("INACTIVE")}>
                      Inativas ({inactiveTables.length})
                    </FilterChip>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {inactiveTables.length > 0 ? (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => onSetTablesActive(tables, true)}
                      className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[var(--forest)] transition hover:bg-[#1f3d32]/10 disabled:opacity-40"
                    >
                      Ativar todas
                    </button>
                  ) : null}
                  {activeTables.length > 0 ? (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => onSetTablesActive(tables, false)}
                      className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--ink-soft)] transition hover:bg-black/5 hover:text-[var(--ink)] disabled:opacity-40"
                    >
                      Desativar todas
                    </button>
                  ) : null}

                  <span className="hidden h-4 w-px bg-[var(--dash-card-border)] sm:inline-block" aria-hidden />

                  <div className="flex items-center gap-1.5">
                    <label className="sr-only" htmlFor="add-tables-count">
                      Adicionar mesas
                    </label>
                    <input
                      id="add-tables-count"
                      className={`${menuField} h-8 w-16 px-2 py-1 text-center text-xs`}
                      inputMode="numeric"
                      value={tableCount}
                      aria-label="Número de mesas a acrescentar"
                      onChange={(event) => onTableCount(event.target.value.replace(/\D/g, ""))}
                    />
                    <button
                      type="button"
                      className="dashboard-btn-secondary h-8 px-2.5 text-xs"
                      disabled={saving || !tableCount || Number(tableCount) < 1}
                      onClick={onCreateTables}
                    >
                      <Plus className="size-3.5" aria-hidden />
                      <SubmitLabel loading={saving} idle="Adicionar" busy="A criar…" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {visibleTables.map((table) => (
                  <TableQrTile
                    key={table.id}
                    table={table}
                    restaurantName={restaurant.name}
                    slug={restaurant.slug}
                    fgColor={restaurant.primaryColor}
                    accentColor={restaurant.accentColor}
                    logoUrl={restaurant.logoUrl}
                    onQrReady={(dataUrl) => {
                      if (dataUrl) tableQrUrlsRef.current[table.id] = dataUrl;
                    }}
                    onToggle={() => onToggleTable(table)}
                    onPreview={() => onPreview(table)}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </article>
    </div>
  );
}

function TableQrTile({
  table,
  restaurantName,
  slug,
  fgColor,
  accentColor,
  logoUrl,
  onQrReady,
  onToggle,
  onPreview,
}: {
  table: DiningTable;
  restaurantName: string;
  slug: string;
  fgColor: string | null;
  accentColor: string | null;
  logoUrl: string | null;
  onQrReady: (dataUrl: string) => void;
  onToggle: () => void;
  onPreview: () => void;
}) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const publicPath = `/m/${slug}`;
  const value = `${windowOrigin()}${publicPath}?mesa=${table.qrToken}`;

  function handleReady(nextUrl: string) {
    setDataUrl(nextUrl);
    onQrReady(nextUrl);
  }

  function printQr() {
    if (!dataUrl) {
      notifyError("O QR ainda está a gerar.");
      return;
    }
    openQrPrintWindow({
      title: `Mesa ${table.number} — ${restaurantName}`,
      restaurantName,
      publicPath,
      items: [{ label: `Mesa ${table.number}`, dataUrl }],
    });
  }

  function downloadQr() {
    if (!dataUrl) {
      notifyError("O QR ainda está a gerar.");
      return;
    }
    const link = document.createElement("a");
    link.href = dataUrl;
    link.download = `mesa-${table.number}.png`;
    link.click();
    notifySuccess("PNG descarregado.");
  }

  return (
    <article
      className={`dashboard-card flex flex-col rounded-xl p-3 transition ${table.active ? "" : "opacity-70"}`}
    >
      <div className="mb-2.5 flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <p className="text-sm font-semibold text-[var(--ink)]">Mesa {table.number}</p>
          <StatusBadge tone={table.active ? "emerald" : "slate"}>{table.active ? "Ativa" : "Inativa"}</StatusBadge>
        </div>
        <RowMenu variant="dashboard">
          <MenuAction variant="dashboard" tone="slate" onClick={onPreview}>
            Ampliar
          </MenuAction>
          <MenuAction variant="dashboard" tone="sky" onClick={downloadQr}>
            <span className="inline-flex items-center gap-1.5">
              <Download className="size-3.5" /> Descarregar PNG
            </span>
          </MenuAction>
          <MenuAction variant="dashboard" tone="emerald" onClick={printQr}>
            <span className="inline-flex items-center gap-1.5">
              <Printer className="size-3.5" /> Imprimir
            </span>
          </MenuAction>
          <MenuDivider variant="dashboard" />
          <MenuAction variant="dashboard" tone={table.active ? "amber" : "emerald"} onClick={onToggle}>
            {table.active ? "Desativar" : "Ativar"}
          </MenuAction>
        </RowMenu>
      </div>

      <button
        type="button"
        onClick={onPreview}
        aria-label={`Ampliar QR da Mesa ${table.number}`}
        className="mx-auto my-1 rounded-2xl transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1f3d32]"
      >
        <QrImage
          value={value}
          caption={`QR da mesa ${table.number}`}
          fgColor={fgColor}
          accentColor={accentColor}
          logoUrl={logoUrl}
          displaySize={144}
          onReady={handleReady}
        />
      </button>

      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[var(--dash-card-border)] pt-2">
        <p className="truncate font-mono text-[10px] text-[var(--ink-soft)]">{publicPath}?mesa=…</p>
        <button
          type="button"
          onClick={printQr}
          title={`Imprimir Mesa ${table.number}`}
          className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-[var(--ink-soft)] transition hover:bg-[#faf7f2] hover:text-[var(--ink)]"
        >
          <Printer className="size-3" aria-hidden />
          Imprimir
        </button>
      </div>
    </article>
  );
}

function QrCard({
  table,
  restaurantName,
  slug,
  fgColor,
  accentColor,
  logoUrl,
  dataUrl,
  onReady,
}: {
  table: DiningTable;
  restaurantName: string;
  slug: string;
  fgColor: string | null;
  accentColor: string | null;
  logoUrl: string | null;
  dataUrl: string | null;
  onReady: (url: string) => void;
}) {
  const publicPath = `/m/${slug}?mesa=${table.qrToken}`;
  const value = `${windowOrigin()}${publicPath}`;
  const host = extractHost(value);

  function printSingle() {
    if (!dataUrl) {
      notifyError("O QR ainda está a gerar.");
      return;
    }
    openQrPrintWindow({
      title: `Mesa ${table.number} — ${restaurantName}`,
      restaurantName,
      publicPath: `/m/${slug}`,
      items: [{ label: `Mesa ${table.number}`, dataUrl }],
    });
  }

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
      <div className="rounded-xl border border-[var(--dash-card-border)] bg-[#faf7f2] px-3 py-2 text-left">
        <p className="truncate font-mono text-xs font-semibold text-[var(--ink)]">/m/{slug}?mesa=…</p>
        {host ? <p className="mt-0.5 truncate font-mono text-[10px] text-[var(--ink-soft)]/75">{host}</p> : null}
      </div>
      {!table.active ? <p className="text-sm text-rose-700">Esta mesa está inativa. O QR público não abre.</p> : null}
      {dataUrl ? (
        <div className="flex justify-center gap-2">
          <a href={dataUrl} download={`mesa-${table.number}.png`} className="dashboard-btn-forest text-xs">
            <Download className="size-3.5" aria-hidden />
            Descarregar PNG
          </a>
          <button type="button" onClick={printSingle} className="dashboard-btn-secondary text-xs">
            <Printer className="size-3.5" aria-hidden />
            Imprimir
          </button>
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
      <article className="dashboard-card rounded-xl p-4">
        <h2 className="text-sm font-semibold text-[var(--ink)]">Convidar funcionário</h2>
        <p className="mt-1 text-xs text-[var(--ink-soft)]">
          A cozinha abre o KDS e marca pratos esgotados. O gestor configura o estabelecimento, a equipa e a subscrição.
        </p>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(10rem,11rem)_auto] lg:items-end">
          <input
            className={menuField}
            placeholder="Nome"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <input
            className={menuField}
            placeholder="Email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <select
            className={`${menuField} min-w-[150px]`}
            value={inviteRole}
            onChange={(event) => setInviteRole(event.target.value as "ADMIN" | "KITCHEN")}
          >
            <option value="KITCHEN">Cozinha</option>
            <option value="ADMIN">Gestor</option>
          </select>
          <button type="button" className="dashboard-btn-forest h-10 text-sm" disabled={saving} onClick={() => void invite()}>
            <SubmitLabel loading={saving} idle="Enviar convite" busy="A enviar…" />
          </button>
        </div>
      </article>

      <div>
        <DataTableToolbar>
          <p className="text-xs text-[var(--ink-soft)]">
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
                    <p className="text-[11px] text-[var(--ink-soft)]">{member.email}</p>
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
                      <RowMenu variant="dashboard">
                        <MenuAction variant="dashboard" tone={member.active ? "amber" : "emerald"} onClick={() => void toggleMember(member)}>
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

const dashControl =
  "w-full rounded-xl border border-[rgba(16,36,28,0.22)] bg-white px-3 py-2.5 text-sm text-[#122b22] outline-none ring-[#1f3d32]/15 placeholder:text-[#6b7a72] focus:border-[#1f3d32] focus:ring-2";

const dashTextarea = `${dashControl} min-h-[4.5rem] resize-y leading-relaxed`;

const menuField =
  "dashboard-menu-field w-full rounded-lg px-3 text-sm ring-[var(--forest)]/20 focus:ring-2";

function DashField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1.5 block font-medium text-[#122b22]">{label}</span>
      {children}
    </label>
  );
}

function DietChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`rounded-xl border px-3 py-3 text-left text-sm font-medium transition ${
        active
          ? "border-[#1f3d32] bg-[rgba(31,61,50,0.1)] text-[#1f3d32] shadow-sm ring-1 ring-[#1f3d32]/20"
          : "border-[rgba(31,61,50,0.14)] bg-white text-[#122b22] hover:bg-[#f5f0e6]"
      }`}
    >
      {children}
    </button>
  );
}

function Switch({
  checked,
  label,
  onClick,
  tone = "dark",
}: {
  checked: boolean;
  label: string;
  onClick: () => void;
  tone?: "dark" | "light";
}) {
  const labelClass =
    tone === "light"
      ? checked
        ? "text-emerald-800"
        : "text-amber-800"
      : "text-slate-400";
  const offTrack = tone === "light" ? "bg-amber-400/70" : "bg-white/15";
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={onClick} className={`inline-flex items-center gap-2 text-xs font-medium ${labelClass}`}>
      <span className={`relative h-5 w-9 shrink-0 rounded-full transition ${checked ? "bg-emerald-600" : offTrack}`}>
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
  tone = "dark",
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
  tone?: "dark" | "light";
}) {
  const toneClass =
    tone === "light"
      ? "bg-[rgba(16,36,28,0.06)] text-[var(--ink-soft)] hover:bg-[rgba(16,36,28,0.1)]"
      : "bg-white/5 text-slate-300 hover:bg-white/10";
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={`grid size-8 place-items-center rounded-lg transition disabled:cursor-not-allowed disabled:opacity-40 ${toneClass}`}
    >
      {children}
    </button>
  );
}

function DishThumb({
  item,
  light = false,
  size = "md",
}: {
  item: MenuItem;
  light?: boolean;
  size?: "sm" | "md";
}) {
  const box = size === "sm" ? "size-14 text-base" : "size-24 text-2xl";
  if (item.imageUrl) {
    return (
      <div
        role="img"
        aria-label={item.name}
        className={`${box} shrink-0 rounded-xl bg-cover bg-center ${item.soldOut ? "opacity-50 grayscale" : ""}`}
        style={{ backgroundImage: `url("${item.imageUrl}")` }}
      />
    );
  }
  const placeholder = light ? "bg-[var(--cream)] text-[var(--ink-soft)]" : "bg-white/5 text-white/70";
  return (
    <div
      className={`grid ${box} shrink-0 place-items-center rounded-xl font-semibold ${placeholder} ${item.soldOut ? "opacity-50" : ""}`}
    >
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
