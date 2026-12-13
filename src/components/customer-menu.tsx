"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Leaf, Search, ShoppingBag, WheatOff, X } from "lucide-react";
import { api, ApiError, publicSocketUrl } from "@/lib/api";
import { useErrorToast } from "@/lib/toast";
import { queryKeys } from "@/lib/query-keys";
import { money } from "@/lib/format";
import {
  clearCartDraft,
  readCartDraft,
  readOrderToken,
  subscribeOrderToken,
  writeCartDraft,
  writeOrderToken,
} from "@/lib/customer-persist";
import { type MenuCategory, type MenuItem, type PublicMenu, type PublicOrder } from "@/lib/types";
import { Button } from "@/components/form-kit";
import { Badge, CategoryTab, DishArt, QuantityControl } from "@/components/menu/dish-row";
import { OrderTracker } from "@/components/menu/order-tracker";
import { EstablishmentLogo } from "@/components/establishment-logo";
import { ThemeSwitch, useMenuTheme } from "@/components/menu/theme";

function brandHex(value: string | null | undefined, fallback: string) {
  return value && /^#[0-9a-fA-F]{6}$/.test(value) ? value : fallback;
}

type CartLine = { item: MenuItem; quantity: number; notes: string };
type ServerCartLine = {
  menuItemId: string;
  name: string;
  price: string;
  quantity: number;
  notes: string | null;
  soldOut: boolean;
  availability: "in" | "low" | "out";
};
type SplitMode = "equal" | "item" | "custom";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ORDER_FOLLOW_MS = 6 * 60 * 60 * 1000;

function cartFromDraft(slug: string) {
  const draft = readCartDraft(slug);
  if (!draft) return { cart: {} as Record<string, CartLine>, tableNumber: "", notes: "" };
  const cart: Record<string, CartLine> = {};
  for (const line of draft.lines) {
    cart[line.itemId] = {
      item: {
        id: line.itemId,
        name: line.name,
        description: null,
        price: line.price,
        imageUrl: line.imageUrl ?? null,
        soldOut: line.soldOut ?? false,
        availability: line.availability ?? "in",
        isVegan: line.isVegan ?? false,
        isGlutenFree: line.isGlutenFree ?? false,
      },
      quantity: line.quantity,
      notes: line.notes,
    };
  }
  return { cart, tableNumber: draft.tableNumber, notes: draft.notes };
}

function blocked(category: MenuCategory, item: MenuItem) {
  return category.soldOut || item.soldOut || item.availability === "out" || item.stockCount === 0;
}

function findItem(menu: PublicMenu | null | undefined, itemId: string) {
  for (const category of menu?.categories ?? []) {
    const item = category.items.find((entry) => entry.id === itemId);
    if (item) return { category, item };
  }
  return null;
}

function cartFromLines(lines: ServerCartLine[], menu: PublicMenu | null | undefined) {
  const next: Record<string, CartLine> = {};
  for (const line of lines) {
    const found = findItem(menu, line.menuItemId);
    const item: MenuItem = found?.item ?? {
      id: line.menuItemId,
      name: line.name,
      description: null,
      price: line.price,
      imageUrl: null,
      soldOut: line.soldOut,
      availability: line.availability,
      isVegan: false,
      isGlutenFree: false,
    };
    next[line.menuItemId] = { item, quantity: line.quantity, notes: line.notes ?? "" };
  }
  return next;
}

export function CustomerMenu() {
  const params = useParams<{ slug: string }>();
  const search = useSearchParams();
  const slug = params.slug;
  const mesa = search.get("mesa");

  const queryClient = useQueryClient();
  const [actionError, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [veganOnly, setVeganOnly] = useState(false);
  const [glutenFreeOnly, setGlutenFreeOnly] = useState(false);
  const [categoryId, setCategoryId] = useState("all");
  const [cart, setCart] = useState<Record<string, CartLine>>({});
  const [detail, setDetail] = useState<{ category: MenuCategory; item: MenuItem } | null>(null);
  const [splitMode, setSplitMode] = useState<SplitMode>("equal");
  const [people, setPeople] = useState("2");
  const [mine, setMine] = useState<Record<string, boolean>>({});
  const [customAmount, setCustomAmount] = useState("");
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [notes, setNotes] = useState("");
  const [sending, setSending] = useState(false);
  const [draftReady, setDraftReady] = useState(false);
  const cartBarRef = useRef<HTMLElement>(null);
  const [cartBarHeight, setCartBarHeight] = useState(0);
  const trackedToken = useSyncExternalStore(subscribeOrderToken, () => readOrderToken(slug), () => null);
  const { choice: themeChoice, dark, setChoice: setThemeChoice } = useMenuTheme();
  const menuQuery = useQuery({
    queryKey: queryKeys.publicMenu(slug),
    queryFn: () => api<PublicMenu>(`/api/public/restaurants/${encodeURIComponent(slug)}/menu`, { token: null }),
    staleTime: 60_000,
  });
  const orderQuery = useQuery({
    queryKey: queryKeys.publicOrder(trackedToken ?? ""),
    queryFn: async () => {
      try {
        return await api<PublicOrder>(`/api/public/orders/${trackedToken}`, { token: null });
      } catch (reason) {
        if (reason instanceof ApiError && reason.status === 404) writeOrderToken(slug, null);
        throw reason;
      }
    },
    enabled: Boolean(trackedToken),
    staleTime: 0,
    refetchInterval: (current) => {
      const data = current.state.data;
      if (!data || data.status === "DELIVERED") return false;
      if (Date.now() - new Date(data.createdAt).getTime() > ORDER_FOLLOW_MS) return false;
      return 20_000;
    },
  });
  const tableToken = mesa && UUID.test(mesa) ? mesa : null;
  const tableQuery = useQuery({
    queryKey: queryKeys.publicTable(tableToken ?? ""),
    queryFn: () => api<{ number: number; restaurant: { slug: string } }>(`/api/public/tables/${tableToken}`, { token: null }),
    enabled: Boolean(tableToken),
    retry: false,
  });

  const menu = menuQuery.data ?? null;
  const order = orderQuery.data ?? null;
  useEffect(() => {
    if (!order || !trackedToken || order.status === "DELIVERED") return;
    if (Date.now() - new Date(order.createdAt).getTime() > ORDER_FOLLOW_MS) writeOrderToken(slug, null);
  }, [order, slug, trackedToken]);
  const lockedNumber = tableQuery.data?.restaurant.slug === slug ? String(tableQuery.data.number) : "";
  const tableLocked = Boolean(lockedNumber);
  const tableMismatch = Boolean(tableQuery.data && tableQuery.data.restaurant.slug !== slug);
  const error =
    actionError ??
    (menuQuery.error instanceof ApiError
      ? menuQuery.error.message
      : menuQuery.error
        ? "Não foi possível abrir o menu."
        : tableMismatch
          ? "Este QR não pertence a este restaurante."
          : tableQuery.error instanceof ApiError
            ? tableQuery.error.message
            : tableQuery.error
              ? "Mesa inválida."
              : null);
  useErrorToast(error);

  const visibleMenu = menu?.restaurant.slug === slug ? menu : null;
  const ordering = visibleMenu?.ordering !== false;
  const shared = Boolean(tableToken && tableLocked && visibleMenu?.restaurant.id && visibleMenu.restaurant.sharedCartEnabled !== false);
  const socketRef = useRef<WebSocket | null>(null);
  const cartRef = useRef(cart);
  const menuRef = useRef(visibleMenu);
  const sharedRef = useRef(shared);
  const flightsRef = useRef<Promise<void>[]>([]);
  const waitersRef = useRef(new Map<string, { resolve: () => void; reject: (error: Error) => void }>());
  const queueRef = useRef<Array<{ op: "add" | "note"; menuItemId: string; delta?: number; notes?: string }>>([]);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const draft = cartFromDraft(slug);
      cartRef.current = draft.cart;
      setCart(draft.cart);
      if (draft.notes) setNotes(draft.notes);
      setDraftReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  useEffect(() => {
    if (!draftReady || shared) return;
    writeCartDraft(slug, {
      lines: Object.values(cart).map((line) => ({
        itemId: line.item.id,
        name: line.item.name,
        price: line.item.price,
        quantity: line.quantity,
        notes: line.notes,
        imageUrl: line.item.imageUrl,
        soldOut: line.item.soldOut,
        availability: line.item.availability,
        isVegan: line.item.isVegan,
        isGlutenFree: line.item.isGlutenFree,
      })),
      tableNumber: "",
      notes,
    });
  }, [cart, draftReady, notes, shared, slug]);

  useEffect(() => {
    if (shared) clearCartDraft(slug);
  }, [shared, slug]);

  useEffect(() => {
    if (!visibleMenu || shared || !draftReady) return;
    setCart((current) => {
      let changed = false;
      const next: Record<string, CartLine> = {};
      for (const [id, line] of Object.entries(current)) {
        const found = findItem(visibleMenu, id);
        if (!found) {
          next[id] = line;
          continue;
        }
        if (found.item !== line.item) changed = true;
        next[id] = { ...line, item: found.item };
      }
      if (!changed) return current;
      cartRef.current = next;
      return next;
    });
  }, [draftReady, shared, visibleMenu]);
  const flushQueue = useCallback(() => {
    const socket = socketRef.current;
    if (!sharedRef.current || !socket || socket.readyState !== WebSocket.OPEN) return Promise.resolve();
    const batch = queueRef.current.splice(0);
    const sent = batch.map((body) => {
      const opId = crypto.randomUUID();
      const promise = new Promise<void>((resolve, reject) => {
        const timer = window.setTimeout(() => {
          waitersRef.current.delete(opId);
          reject(new Error("O carrinho da mesa não respondeu."));
        }, 4000);
        waitersRef.current.set(opId, {
          resolve: () => {
            window.clearTimeout(timer);
            resolve();
          },
          reject: (error) => {
            window.clearTimeout(timer);
            reject(error);
          },
        });
      });
      flightsRef.current.push(promise);
      void promise.finally(() => {
        flightsRef.current = flightsRef.current.filter((entry) => entry !== promise);
      });
      socket.send(JSON.stringify({ ...body, opId }));
      return promise;
    });
    return Promise.all(sent).then(() => undefined);
  }, []);
  const sendOp = useCallback((body: { op: "add" | "note"; menuItemId: string; delta?: number; notes?: string }) => {
    if (!sharedRef.current) return Promise.resolve();
    queueRef.current.push(body);
    return flushQueue();
  }, [flushQueue]);

  useEffect(() => {
    menuRef.current = visibleMenu;
    sharedRef.current = shared;
  }, [shared, visibleMenu]);

  useEffect(() => {
    const waiters = waitersRef.current;
    const restaurantId = visibleMenu?.restaurant.id;
    if (!restaurantId) return;
    const wsUrl = publicSocketUrl(restaurantId, tableToken);
    if (!wsUrl) return;
    const socket = new WebSocket(wsUrl);
    socketRef.current = socket;
    socket.onopen = () => {
      void flushQueue();
    };
    socket.onmessage = (event) => {
      let message: {
        event?: string;
        data?: {
          lines?: ServerCartLine[];
          opId?: string | null;
          error?: string;
          publicToken?: string;
          status?: PublicOrder["status"];
          updatedAt?: string;
          cart?: { lines?: ServerCartLine[] };
        };
      };
      try {
        message = JSON.parse(String(event.data)) as typeof message;
      } catch {
        return;
      }
      if (message.event === "MENU_UPDATED") {
        void queryClient.invalidateQueries({ queryKey: queryKeys.publicMenu(slug) });
      }
      if (message.event === "ORDER_STATUS_UPDATED" && message.data?.publicToken && message.data.status) {
        const token = message.data.publicToken;
        if (readOrderToken(slug) === token) {
          queryClient.setQueryData<PublicOrder>(queryKeys.publicOrder(token), (current) =>
            current ? { ...current, status: message.data?.status ?? current.status, updatedAt: message.data?.updatedAt ?? current.updatedAt } : current,
          );
        }
      }
      if (message.event === "CART_UPDATED" && sharedRef.current && message.data?.lines) {
        const unsynced = queueRef.current.length > 0 || waitersRef.current.size > 0;
        if (message.data.lines.length === 0 && !message.data.opId && unsynced) {
          void flushQueue();
        } else {
          const next = cartFromLines(message.data.lines, menuRef.current);
          cartRef.current = next;
          setCart(next);
        }
        const waiter = message.data.opId ? waitersRef.current.get(message.data.opId) : undefined;
        if (message.data.opId && waiter) {
          waitersRef.current.delete(message.data.opId);
          waiter.resolve();
        }
      }
      if (message.event === "CART_REJECTED") {
        if (message.data?.cart?.lines) {
          const next = cartFromLines(message.data.cart.lines, menuRef.current);
          cartRef.current = next;
          setCart(next);
        }
        setError(message.data?.error ?? "Não foi possível atualizar o carrinho.");
        const waiter = message.data?.opId ? waitersRef.current.get(message.data.opId) : undefined;
        if (message.data?.opId && waiter) {
          waitersRef.current.delete(message.data.opId);
          waiter.reject(new Error(message.data.error ?? "falhou"));
        }
      }
    };
    return () => {
      socket.close();
      if (socketRef.current === socket) socketRef.current = null;
      for (const waiter of waiters.values()) waiter.reject(new Error("ligação fechada"));
      waiters.clear();
    };
  }, [flushQueue, queryClient, shared, slug, tableToken, visibleMenu?.restaurant.id]);
  const shownTable = lockedNumber;

  const menuCategories = visibleMenu?.categories ?? [];
  const activeCategory = menuCategories.some((category) => category.id === categoryId) ? categoryId : "all";
  const categories = useMemo(() => {
    if (!visibleMenu) return [];
    const needle = query.trim().toLowerCase();
    return visibleMenu.categories
      .filter((category) => activeCategory === "all" || category.id === activeCategory)
      .map((category) => ({
        ...category,
        items: category.items.filter((item) => {
          if (veganOnly && !item.isVegan) return false;
          if (glutenFreeOnly && !item.isGlutenFree) return false;
          if (!needle) return true;
          return (
            item.name.toLowerCase().includes(needle) ||
            (item.description ?? "").toLowerCase().includes(needle)
          );
        }),
      }))
      .filter((category) => category.items.length > 0);
  }, [activeCategory, glutenFreeOnly, visibleMenu, query, veganOnly]);

  const dishCount = useMemo(
    () => visibleMenu?.categories.reduce((sum, category) => sum + category.items.length, 0) ?? 0,
    [visibleMenu],
  );
  const menuIsEmpty = dishCount === 0;
  const hasActiveFilters = Boolean(query.trim()) || veganOnly || glutenFreeOnly;
  const menuPrimary = brandHex(visibleMenu?.restaurant.primaryColor, "#1f3d32");
  const menuAccent = brandHex(visibleMenu?.restaurant.accentColor, "#10b981");
  const menuThemeStyle = {
    "--menu-primary": menuPrimary,
    "--menu-accent": menuAccent,
  } as CSSProperties;

  const lines = Object.values(cart).filter((line) => {
    for (const category of visibleMenu?.categories ?? []) {
      const item = category.items.find((entry) => entry.id === line.item.id);
      if (item) return !blocked(category, item);
    }
    return false;
  });
  const count = lines.reduce((sum, line) => sum + line.quantity, 0);
  const total = lines.reduce((sum, line) => sum + Number(line.item.price) * line.quantity, 0);
  const offers = new Map<string, { kind: "PAIR" | "EXTRA"; itemId: string; name: string; price: string | number }>();
  for (const line of lines) {
    for (const suggestion of line.item.suggestions ?? []) {
      if (!suggestion.itemId || !suggestion.name || cart[suggestion.itemId]) continue;
      offers.set(`${suggestion.kind}:${suggestion.itemId}`, {
        kind: suggestion.kind,
        itemId: suggestion.itemId,
        name: suggestion.name,
        price: suggestion.price ?? 0,
      });
    }
  }
  const offerList = [...offers.values()];
  const itemShare = lines
    .filter((line) => mine[line.item.id] !== false)
    .reduce((sum, line) => sum + Number(line.item.price) * line.quantity, 0);
  const customShare = Number(customAmount.replace(",", ".")) || 0;
  const peopleCount = Math.max(1, Number(people) || 1);
  const share = splitMode === "equal" ? total / peopleCount : splitMode === "item" ? itemShare : customShare;
  const remainder = Math.round((total - share) * 100) / 100;
  const showCartBar = total > 0;

  useEffect(() => {
    const node = cartBarRef.current;
    if (!showCartBar || !node) return;
    const update = () => setCartBarHeight(node.getBoundingClientRect().height);
    const frame = window.requestAnimationFrame(update);
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [showCartBar, count]);

  function setQuantity(category: MenuCategory, item: MenuItem, quantity: number) {
    const currentQty = cartRef.current[item.id]?.quantity ?? 0;
    const delta = quantity - currentQty;
    if (delta > 0 && (blocked(category, item) || !ordering)) return;
    const next = { ...cartRef.current };
    if (quantity <= 0) delete next[item.id];
    else next[item.id] = { item, quantity, notes: cartRef.current[item.id]?.notes ?? "" };
    cartRef.current = next;
    setCart(next);
    if (delta === 0) return;
    void sendOp({ op: "add", menuItemId: item.id, delta }).catch((reason: unknown) => {
      if (reason instanceof Error && reason.message === "ligação fechada") return;
      setError(reason instanceof Error ? reason.message : "Não foi possível atualizar o carrinho.");
    });
  }

  async function submitOrder() {
    const number = Number(shownTable);
    if (!Number.isInteger(number) || number < 1) {
      setError("Abre o menu pelo QR da mesa.");
      return;
    }
    if (lines.length === 0) return;
    setSending(true);
    setError(null);
    let liveCart = Boolean(shared && tableToken && socketRef.current?.readyState === WebSocket.OPEN);
    const items = lines.map((line) => ({
      menuItemId: line.item.id,
      quantity: line.quantity,
      notes: line.notes.trim() || undefined,
    }));
    try {
      if (liveCart) {
        try {
          await flushQueue();
          await Promise.all(flightsRef.current);
        } catch {
          liveCart = false;
        }
      }
      const created = await api<PublicOrder>("/api/public/orders", {
        token: null,
        body: {
          slug,
          tableNumber: number,
          notes: notes.trim() || undefined,
          items,
          ...(liveCart && tableToken ? { qrToken: tableToken } : {}),
        },
      });
      queryClient.setQueryData(queryKeys.publicOrder(created.publicToken), created);
      writeOrderToken(slug, created.publicToken);
      clearCartDraft(slug);
      cartRef.current = {};
      setCart({});
      setNotes("");
      setCheckoutOpen(false);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Não foi possível enviar o pedido.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div
      suppressHydrationWarning
      className={`${dark ? "dark bg-[#070b14] scheme-dark" : "bg-[#f5f0e6] scheme-light"} min-h-screen md:flex md:flex-col md:items-center md:justify-center md:py-8`}
    >
      <main
        style={{ ...menuThemeStyle, borderTopColor: menuAccent }}
        className="relative mx-auto flex min-h-screen w-full max-w-md flex-col border-t-4 bg-white text-black md:min-h-[844px] md:overflow-hidden md:rounded-[2rem] md:border md:border-gray-200 md:shadow-2xl dark:bg-[#0c121c] dark:text-white dark:md:border-white/10"
      >
        <header className="px-4 pb-3 pt-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              {visibleMenu ? (
                <EstablishmentLogo
                  name={visibleMenu.restaurant.name}
                  logoUrl={visibleMenu.restaurant.logoUrl}
                  size="md"
                  rounded="full"
                  primaryColor={menuPrimary}
                />
              ) : null}
              <div className="min-w-0">
                <h1 className="text-xl font-semibold">{visibleMenu?.restaurant.name ?? "A abrir o menu…"}</h1>
                {shownTable ? (
                  <span
                    className="mt-1 inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold"
                    style={{
                      color: menuPrimary,
                      backgroundColor: `color-mix(in srgb, ${menuAccent} 22%, white)`,
                    }}
                  >
                    Mesa {shownTable}
                  </span>
                ) : visibleMenu?.restaurant.openingHours ? (
                  <p className="mt-0.5 text-sm text-gray-500">Horário: {visibleMenu.restaurant.openingHours}</p>
                ) : null}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <ThemeSwitch choice={themeChoice} onChange={setThemeChoice} />
              <div
                className="grid size-9 place-items-center rounded-full text-white dark:bg-white/10 dark:text-white"
                style={{ backgroundColor: menuPrimary }}
              >
                <ShoppingBag className="size-4" />
                {count > 0 ? <span className="sr-only">{count} itens no pedido</span> : null}
              </div>
            </div>
          </div>
          {visibleMenu && !menuIsEmpty ? (
            <label className="mt-3 flex items-center gap-2 rounded-full border border-gray-200 bg-gray-50 px-3 py-2 dark:border-white/10 dark:bg-white/5">
              <Search className="size-4 text-gray-400" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Procurar prato"
                className="w-full bg-transparent text-sm text-black outline-none placeholder:text-gray-400 dark:text-white"
              />
            </label>
          ) : null}
        </header>

        {visibleMenu && !menuIsEmpty ? (
          <nav className="sticky top-0 z-20 border-b border-gray-100 bg-white/95 backdrop-blur dark:border-white/10 dark:bg-[#0c121c]/95">
            <div className="flex overflow-x-auto px-2">
              {menuCategories.length > 1 ? (
                <CategoryTab themed active={activeCategory === "all"} onClick={() => setCategoryId("all")}>
                  Todas
                </CategoryTab>
              ) : null}
              {menuCategories.map((category) => (
                <CategoryTab
                  key={category.id}
                  themed
                  active={activeCategory === category.id}
                  onClick={() => setCategoryId(category.id)}
                >
                  {category.name}
                </CategoryTab>
              ))}
              <span className="mx-1 w-px shrink-0 self-stretch bg-gray-200 dark:bg-white/10" aria-hidden />
              <CategoryTab themed active={veganOnly} pressed={veganOnly} onClick={() => setVeganOnly((value) => !value)}>
                <Leaf className="size-3.5" />
                Vegetariano
              </CategoryTab>
              <CategoryTab themed active={glutenFreeOnly} pressed={glutenFreeOnly} onClick={() => setGlutenFreeOnly((value) => !value)}>
                <WheatOff className="size-3.5" />
                Sem glúten
              </CategoryTab>
            </div>
          </nav>
        ) : null}

        <div
          className="flex-1"
          style={{ paddingBottom: (showCartBar ? Math.max(cartBarHeight, 72) : 0) + 16 }}
        >
          {visibleMenu && !ordering ? (
            <p className="mx-4 mt-3 rounded-2xl bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-100">Este estabelecimento ainda não está a receber pedidos. O menu pode ser consultado.</p>
          ) : null}
          {order ? (
            <div className="px-4 pt-3">
              <OrderTracker order={order} />
            </div>
          ) : null}
          {!visibleMenu && !error ? <div className="mx-4 mt-4 h-28 animate-pulse rounded-2xl bg-gray-100 dark:bg-white/5" /> : null}
          {visibleMenu && menuIsEmpty ? (
            <div className="px-6 py-16 text-center">
              <p className="text-lg font-semibold text-black dark:text-white">A ementa deste restaurante está a ser preparada.</p>
              <p className="mt-2 text-sm text-gray-500">Volta em breve — os pratos aparecem aqui assim que o gestor publicar a ementa.</p>
            </div>
          ) : null}
          {visibleMenu && !menuIsEmpty && hasActiveFilters && categories.length === 0 ? (
            <p className="px-4 py-6 text-sm text-gray-500">Nenhum prato corresponde à pesquisa.</p>
          ) : null}
          {categories.map((category) => (
            <section key={category.id}>
              <div className="flex items-baseline justify-between gap-3 px-4 pb-1 pt-4">
                <h2 className="text-sm font-bold text-black dark:text-white">
                  {category.name}
                  {category.availableFrom && category.availableUntil ? (
                    <span className="ml-2 text-xs font-medium text-gray-500">
                      {category.availableFrom}–{category.availableUntil}
                    </span>
                  ) : null}
                </h2>
                {category.soldOut ? <span className="text-xs font-medium text-rose-600 dark:text-rose-300">Esgotada</span> : null}
              </div>
              {category.items.map((item) => {
                const line = cart[item.id];
                const unavailable = blocked(category, item);
                const quantity = line?.quantity ?? 0;
                return (
                  <article key={item.id} className="flex gap-3 border-b border-gray-100 px-4 py-3 dark:border-white/10">
                    <button type="button" className="shrink-0" aria-label={item.name} onClick={() => setDetail({ category, item })}>
                      <DishArt item={item} unavailable={unavailable} />
                    </button>
                    <div className="flex min-w-0 flex-1 flex-col">
                      <div className="flex items-start justify-between gap-3">
                        <button type="button" className="min-w-0 text-left" onClick={() => setDetail({ category, item })}>
                          <h3 className="font-semibold leading-snug text-black dark:text-white">{item.name}</h3>
                        </button>
                        <p className="shrink-0 text-sm font-semibold text-[var(--menu-primary,#1f3d32)] dark:text-white">
                          {money(item.price)}
                        </p>
                      </div>
                      {item.description ? <p className="mt-1 line-clamp-2 text-sm leading-snug text-gray-500">{item.description}</p> : null}
                      {item.isVegan || item.isGlutenFree || unavailable || item.availability === "low" ? (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {item.isVegan ? <Badge>Vegetariano</Badge> : null}
                          {item.isGlutenFree ? <Badge>Sem glúten</Badge> : null}
                          {unavailable ? <Badge tone="danger">Esgotado</Badge> : null}
                          {!unavailable && item.availability === "low" ? <Badge tone="warn">Poucas unidades</Badge> : null}
                        </div>
                      ) : null}
                      <div className="mt-auto flex justify-end pt-2">
                        <QuantityControl
                          themed
                          quantity={unavailable ? 0 : quantity}
                          disabled={unavailable || !ordering}
                          onAdd={() => setQuantity(category, item, quantity + 1)}
                          onRemove={() => setQuantity(category, item, quantity - 1)}
                        />
                      </div>
                    </div>
                  </article>
                );
              })}
            </section>
          ))}
        </div>

        {showCartBar ? (
          <footer ref={cartBarRef} className="sticky bottom-0 z-10 border-t border-gray-100 bg-white/95 p-3 backdrop-blur dark:border-white/10 dark:bg-[#0c121c]/95">
            <button
              type="button"
              onClick={() => setCheckoutOpen(true)}
              className="flex w-full items-center justify-between gap-3 rounded-full px-4 py-3 text-left text-sm font-semibold text-white dark:bg-white dark:text-black"
              style={{ backgroundColor: menuPrimary }}
            >
              <span>
                {count} {count === 1 ? "item" : "itens"}
              </span>
              <span>Ver pedido · {money(total)}</span>
            </button>
          </footer>
        ) : null}
        {showCartBar && checkoutOpen ? (
          <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/60" role="presentation" onClick={() => setCheckoutOpen(false)}>
            <div
              role="dialog"
              aria-labelledby="checkout-title"
              className="max-h-[85vh] w-full max-w-md space-y-4 overflow-y-auto rounded-t-3xl border border-gray-200 bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-black dark:border-white/10 dark:bg-[#121b2b] dark:text-white"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 id="checkout-title" className="text-lg font-semibold">
                    Pedido
                  </h2>
                  <p className="text-sm text-gray-500">
                    {shownTable
                      ? `Mesa ${shownTable}`
                      : visibleMenu?.restaurant.openingHours
                        ? `Horário: ${visibleMenu.restaurant.openingHours}`
                        : null}
                  </p>
                </div>
                <button type="button" aria-label="Fechar" onClick={() => setCheckoutOpen(false)} className="grid size-9 place-items-center rounded-full bg-gray-100 dark:bg-white/5">
                  <X className="size-4" />
                </button>
              </div>
              <ul className="space-y-2 text-sm">
                {lines.map((line) => (
                  <li key={line.item.id} className="flex items-center justify-between gap-3">
                    <span>
                      {line.quantity}× {line.item.name}
                    </span>
                    <span className="text-black dark:text-emerald-300">{money(Number(line.item.price) * line.quantity)}</span>
                  </li>
                ))}
              </ul>
              {shared ? <p className="text-xs text-black dark:text-emerald-300">Carrinho partilhado desta mesa</p> : null}
              <div className="space-y-2 rounded-2xl bg-gray-50 dark:bg-black/30 p-3 text-sm">
                <div className="flex gap-2">
                  {(["equal", "item", "custom"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setSplitMode(mode)}
                      className={`rounded-full px-3 py-1 text-xs ${splitMode === mode ? "bg-emerald-500 text-slate-950" : "bg-gray-100 dark:bg-white/5 text-gray-600 dark:text-slate-300"}`}
                    >
                      {mode === "equal" ? "Igual" : mode === "item" ? "Por prato" : "Valor"}
                    </button>
                  ))}
                </div>
                {splitMode === "equal" ? (
                  <label className="flex items-center justify-between gap-3 text-xs text-gray-500">
                    Pessoas
                    <input
                      type="number"
                      min={1}
                      inputMode="numeric"
                      value={people}
                      onChange={(event) => setPeople(event.target.value)}
                      className="w-16 rounded-xl border border-gray-200 bg-gray-50 px-2 py-1 text-sm text-black outline-none dark:border-white/10 dark:bg-black/30 dark:text-white"
                    />
                  </label>
                ) : null}
                {splitMode === "item" ? (
                  <ul className="space-y-1">
                    {lines.map((line) => (
                      <li key={line.item.id}>
                        <label className="flex items-center gap-2 text-xs text-gray-600 dark:text-slate-300">
                          <input
                            type="checkbox"
                            checked={mine[line.item.id] !== false}
                            onChange={(event) => setMine((current) => ({ ...current, [line.item.id]: event.target.checked }))}
                          />
                          {line.quantity}× {line.item.name}
                        </label>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {splitMode === "custom" ? (
                  <input
                    inputMode="decimal"
                    value={customAmount}
                    onChange={(event) => setCustomAmount(event.target.value)}
                    placeholder="Quanto pagas"
                    className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-black outline-none dark:border-white/10 dark:bg-black/30 dark:text-white"
                  />
                ) : null}
                <p className="text-emerald-800 dark:text-emerald-200">A tua parte {money(share)}</p>
                <p className="text-xs text-gray-500">Resto da mesa {money(Math.max(remainder, 0))}</p>
              </div>
              {offerList.length > 0 ? (
                <div className="flex gap-2 overflow-x-auto">
                  {offerList.map((offer) => (
                    <button
                      key={`${offer.kind}-${offer.itemId}`}
                      type="button"
                      className="shrink-0 rounded-full bg-gray-100 dark:bg-white/5 px-3 py-1 text-xs text-gray-800 dark:text-slate-200"
                      onClick={() => {
                        const found = findItem(visibleMenu, offer.itemId);
                        if (!found) return;
                        setQuantity(found.category, found.item, (cart[offer.itemId]?.quantity ?? 0) + 1);
                      }}
                    >
                      {offer.kind === "PAIR" ? "Combina com" : "Acrescentar"} {offer.name} · +{money(offer.price)}
                    </button>
                  ))}
                </div>
              ) : null}
              <label className="block text-xs text-gray-500">
                Observações
                <input
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Sem cebola, alergias…"
                  className="mt-1 w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2 text-sm text-black outline-none dark:text-white"
                />
              </label>
              <Button className="w-full py-3" disabled={!ordering || count === 0 || sending} onClick={() => void submitOrder()}>
                {sending ? "A enviar…" : `Enviar pedido · ${money(total)}`}
              </Button>
            </div>
          </div>
        ) : null}
        {detail ? (
          <div className="absolute inset-0 z-20 flex items-end bg-black/60 p-3">
            <div className="w-full space-y-3 rounded-3xl border border-gray-200 bg-white p-4 text-black dark:border-white/10 dark:bg-[#121b2b] dark:text-white">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold">{detail.item.name}</h2>
                  {detail.item.description ? <p className="mt-1 text-sm text-gray-500">{detail.item.description}</p> : null}
                </div>
                <button type="button" aria-label="Fechar" onClick={() => setDetail(null)} className="grid size-9 place-items-center rounded-full bg-gray-100 dark:bg-white/5">
                  <X className="size-4" />
                </button>
              </div>
              <p className="font-semibold text-[var(--menu-primary,#1f3d32)] dark:text-emerald-300">{money(detail.item.price)}</p>
              {(detail.item.suggestions ?? []).length > 0 ? (
                <ul className="space-y-2">
                  {detail.item.suggestions?.map((suggestion) => (
                    <li key={`${suggestion.kind}-${suggestion.itemId}`}>
                      <button
                        type="button"
                        className="w-full rounded-2xl bg-gray-50 dark:bg-black/30 px-3 py-2 text-left text-sm"
                        onClick={() => {
                          if (!suggestion.itemId) return;
                          const found = findItem(visibleMenu, suggestion.itemId);
                          if (!found) return;
                          setQuantity(found.category, found.item, (cart[suggestion.itemId]?.quantity ?? 0) + 1);
                        }}
                      >
                        {suggestion.kind === "PAIR" ? "Combina com" : "Acrescentar"} {suggestion.name} · +{money(suggestion.price ?? 0)}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-gray-500">Sem sugestões para este prato.</p>
              )}
              <Button
                className="w-full"
                disabled={blocked(detail.category, detail.item)}
                onClick={() => setQuantity(detail.category, detail.item, (cart[detail.item.id]?.quantity ?? 0) + 1)}
              >
                {blocked(detail.category, detail.item) ? "Esgotado" : "Adicionar"}
              </Button>
            </div>
          </div>
        ) : null}
      </main>
      <p className="hidden px-4 pb-2 pt-4 text-center text-xs text-[#3d5246] md:block dark:text-white/45">
        Ementa digital por QR Menu
      </p>
    </div>
  );
}
