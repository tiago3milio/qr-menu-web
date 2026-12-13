"use client";

import { useCallback, useDeferredValue, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, BellRing, Check, CheckCircle2, ChefHat, Clock, Flame, Volume2, VolumeX } from "lucide-react";
import { api, ApiError, kitchenSocketUrl } from "@/lib/api";
import { useErrorToast } from "@/lib/toast";
import { elapsed, money, ticketCode } from "@/lib/format";
import { queryKeys } from "@/lib/query-keys";
import { parseSession, readSessionRaw, subscribeSession } from "@/lib/session";
import { NEXT_STATUS, type KitchenOrder, type OrderStatus } from "@/lib/types";
import { SignOutButton } from "@/components/sign-out-button";
import { StockPanel } from "@/components/stock-panel";

type Live = "connecting" | "live" | "offline";

type ColumnConfig = {
  status: Exclude<OrderStatus, "DELIVERED">;
  title: string;
  emptyText: string;
  action: string;
  dotClass: string;
  barClass: string;
  badgeClass: string;
  buttonClass: string;
};

const columns: ColumnConfig[] = [
  {
    status: "PENDING",
    title: "Em espera",
    emptyText: "Nenhum pedido em espera",
    action: "Começar preparação",
    dotClass: "bg-amber-400",
    barClass: "bg-amber-500",
    badgeClass: "bg-amber-400/20 text-amber-200 ring-1 ring-amber-400/30",
    buttonClass: "bg-[#1f3d32] text-[#faf7f2] hover:bg-[#162e25]",
  },
  {
    status: "PREPARING",
    title: "Em preparação",
    emptyText: "Nenhum pedido em preparação",
    action: "Marcar pronto",
    dotClass: "bg-sky-400",
    barClass: "bg-sky-500",
    badgeClass: "bg-sky-400/20 text-sky-200 ring-1 ring-sky-400/30",
    buttonClass: "bg-[#0f4c5c] text-[#faf7f2] hover:bg-[#0b3a47]",
  },
  {
    status: "READY",
    title: "Pronto a servir",
    emptyText: "Nenhum pedido pronto a servir",
    action: "Entregue",
    dotClass: "bg-emerald-400",
    barClass: "bg-emerald-600",
    badgeClass: "bg-emerald-400/20 text-emerald-200 ring-1 ring-emerald-400/30",
    buttonClass: "bg-emerald-700 text-[#faf7f2] hover:bg-emerald-800",
  },
];

function columnEmptyIcon(status: ColumnConfig["status"]) {
  if (status === "PENDING") return <Clock className="size-5 text-[#faf7f2]/40" aria-hidden />;
  if (status === "PREPARING") return <Flame className="size-5 text-[#faf7f2]/40" aria-hidden />;
  return <CheckCircle2 className="size-5 text-[#faf7f2]/40" aria-hidden />;
}

const SOUND_STORAGE_KEY = "kds-sound-muted";
const soundListeners = new Set<() => void>();

function subscribeSoundPreference(listener: () => void) {
  soundListeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === SOUND_STORAGE_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    soundListeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function readSoundMuted() {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(SOUND_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function writeSoundMuted(muted: boolean) {
  try {
    window.localStorage.setItem(SOUND_STORAGE_KEY, muted ? "1" : "0");
  } catch {
    // Sem acesso a storage em modo privado restrito.
  }
  soundListeners.forEach((listener) => listener());
}

export function KdsBoard() {
  const queryClient = useQueryClient();
  const [live, setLive] = useState<Live>("connecting");
  const [actionError, setError] = useState<string | null>(null);
  const [now, setNow] = useState(0);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [view, setView] = useState<"orders" | "stock">("orders");
  const isMuted = useSyncExternalStore(subscribeSoundPreference, readSoundMuted, () => false);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const isMutedRef = useRef(isMuted);
  const audioContextRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    return () => {
      const ctx = audioContextRef.current;
      audioContextRef.current = null;
      if (ctx) void ctx.close().catch(() => undefined);
    };
  }, []);

  const authorizeAudio = useCallback(async () => {
    writeSoundMuted(false);
    const unlocked = await unlockAndChime(audioContextRef, true);
    setAudioUnlocked(unlocked);
  }, []);

  const toggleAudio = useCallback(() => {
    if (isMuted || !audioUnlocked) {
      void authorizeAudio();
      return;
    }
    writeSoundMuted(true);
  }, [audioUnlocked, authorizeAudio, isMuted]);

  const sessionRaw = useSyncExternalStore(subscribeSession, () => readSessionRaw() ?? "", () => "");
  const session = parseSession(sessionRaw || null);
  const isManager = session?.user.role === "ADMIN";
  const canStock = isManager || session?.user.role === "KITCHEN";
  const restaurantId = session?.user.restaurantId ?? null;
  const ordersQuery = useQuery({
    queryKey: queryKeys.orders(restaurantId ?? ""),
    queryFn: () => api<KitchenOrder[]>(`/api/restaurants/${restaurantId}/orders`),
    enabled: Boolean(restaurantId),
  });
  const orders = (ordersQuery.data ?? []).map(normalizeOrder).filter((order): order is KitchenOrder => order !== null);
  const visibleOrders = useDeferredValue(orders);
  const activeOrdersCount = visibleOrders.filter((order) => order.status !== "DELIVERED").length;
  const error =
    actionError ??
    (session && !restaurantId
      ? "Esta conta não tem restaurante."
      : ordersQuery.error instanceof ApiError
        ? ordersQuery.error.message
        : ordersQuery.error
          ? "Não foi possível ler os pedidos."
          : null);
  useErrorToast(error);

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
        if (!cancelled) setLive("offline");
        return;
      }
      socket = new WebSocket(wsUrl, [`bearer.${token}`]);
      socket.onopen = () => {
        setLive("live");
        retry = 0;
      };
      socket.onclose = () => {
        setLive("offline");
        if (stopped) return;
        retry += 1;
        timer = window.setTimeout(connect, Math.min(10000, 500 * retry));
      };
      socket.onmessage = (event) => {
        let message: { event?: string; data?: unknown };
        try {
          message = JSON.parse(String(event.data)) as { event?: string; data?: unknown };
        } catch {
          return;
        }
        if (message.event === "NEW_ORDER") {
          const order = normalizeOrder(message.data);
          if (!order) return;
          if (!isMutedRef.current) {
            void playOrderChime(audioContextRef).then((played) => {
              if (played) setAudioUnlocked(true);
            });
          }
          queryClient.setQueryData<KitchenOrder[]>(queryKeys.orders(restaurantId), (current = []) => [
            order,
            ...current.filter((entry) => entry.id !== order.id),
          ]);
        }
        if (message.event === "MENU_UPDATED") {
          void queryClient.invalidateQueries({ queryKey: queryKeys.stock(restaurantId) });
        }
        if (message.event === "ORDER_STATUS_UPDATED" && message.data && typeof message.data === "object") {
          const update = message.data as { orderId?: string; status?: OrderStatus; updatedAt?: string };
          if (!update.orderId || !update.status) return;
          queryClient.setQueryData<KitchenOrder[]>(queryKeys.orders(restaurantId), (current = []) =>
            current.map((order) =>
              order.id === update.orderId
                ? { ...order, status: update.status as OrderStatus, updatedAt: update.updatedAt ?? order.updatedAt }
                : order,
            ),
          );
        }
      };
    };

    void (async () => {
      try {
        const ticket = await fetch("/api/session/token");
        const data = (await ticket.json()) as { token?: string };
        if (!ticket.ok || !data.token) throw new Error("Sem sessão.");
        token = data.token;
      } catch {
        if (!cancelled) setError("A sessão não abre o canal da cozinha.");
        return;
      }
      if (!cancelled) connect();
    })();

    const kick = window.setTimeout(() => setNow(Date.now()), 0);
    const clock = window.setInterval(() => setNow(Date.now()), 30000);
    return () => {
      cancelled = true;
      stopped = true;
      window.clearTimeout(timer);
      window.clearTimeout(kick);
      window.clearInterval(clock);
      socket?.close();
    };
  }, [queryClient, restaurantId]);

  async function advance(order: KitchenOrder) {
    const next = NEXT_STATUS[order.status];
    if (!next || !restaurantId) return;
    setPendingId(order.id);
    setError(null);
    queryClient.setQueryData<KitchenOrder[]>(queryKeys.orders(restaurantId), (current = []) =>
      current.map((entry) => (entry.id === order.id ? { ...entry, status: next } : entry)),
    );
    try {
      const updated = await api<unknown>(`/api/orders/${order.id}/status`, {
        method: "PATCH",
        body: { status: next },
      });
      const normalized = normalizeOrder(updated);
      if (normalized) {
        queryClient.setQueryData<KitchenOrder[]>(queryKeys.orders(restaurantId), (current = []) =>
          current.map((entry) => (entry.id === normalized.id ? normalized : entry)),
        );
      }
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Não foi possível avançar o pedido.");
      await queryClient.invalidateQueries({ queryKey: queryKeys.orders(restaurantId) });
    } finally {
      setPendingId(null);
    }
  }

  return (
    <div
      className="flex min-h-screen flex-col px-4 py-4 text-[#faf7f2] sm:px-5"
      style={{
        fontFamily: "var(--font-marketing), var(--font-geist-sans), sans-serif",
        background:
          "radial-gradient(900px 480px at 92% -10%, rgba(214, 178, 94, 0.14), transparent 58%), #122b22",
      }}
    >
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3.5">
        <div className="flex flex-wrap items-center gap-3">
          {isManager ? (
            <>
              <Link
                href="/admin"
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-[#faf7f2] transition hover:bg-white/15"
              >
                <ArrowLeft className="size-3.5" aria-hidden />
                Voltar ao painel
              </Link>
              <span className="hidden h-6 w-px bg-white/15 sm:block" aria-hidden />
            </>
          ) : null}
          <div className="flex items-center gap-3">
            <div className="grid size-11 shrink-0 place-items-center rounded-2xl border border-emerald-300/20 bg-emerald-400/15 text-emerald-200">
              <ChefHat className="size-5" aria-hidden />
            </div>
            <div>
              <h1
                className="text-2xl font-medium leading-none tracking-[-0.03em] text-[#faf7f2] sm:text-[1.75rem]"
                style={{ fontFamily: "var(--font-display), serif" }}
              >
                Cozinha
              </h1>
              <p className="mt-1 text-xs text-[#faf7f2]/70 sm:text-sm">Pedidos em tempo real e controlo de stock</p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          {canStock ? (
            <div
              role="tablist"
              aria-label="Vista da cozinha"
              className="flex items-center rounded-full border border-white/15 bg-white/10 p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={view === "orders"}
                onClick={() => setView("orders")}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                  view === "orders"
                    ? "bg-[#faf7f2] text-[#122b22] shadow-sm"
                    : "text-[#faf7f2]/80 hover:text-[#faf7f2]"
                }`}
              >
                Pedidos
                {activeOrdersCount > 0 ? (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[11px] leading-none tabular-nums ${
                      view === "orders" ? "bg-[#122b22]/10 text-[#122b22]" : "bg-white/15 text-[#faf7f2]"
                    }`}
                  >
                    {activeOrdersCount}
                  </span>
                ) : null}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={view === "stock"}
                onClick={() => setView("stock")}
                className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                  view === "stock"
                    ? "bg-[#faf7f2] text-[#122b22] shadow-sm"
                    : "text-[#faf7f2]/80 hover:text-[#faf7f2]"
                }`}
              >
                Stock
              </button>
            </div>
          ) : null}

          <button
            type="button"
            onClick={toggleAudio}
            aria-pressed={!isMuted && audioUnlocked}
            title={
              isMuted
                ? "Ativar som de novos pedidos"
                : audioUnlocked
                  ? "Silenciar alerta de novos pedidos"
                  : "Autorizar e testar alerta sonoro"
            }
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
              isMuted
                ? "border-white/10 bg-white/5 text-[#faf7f2]/60 hover:bg-white/10 hover:text-[#faf7f2]"
                : audioUnlocked
                  ? "border-white/15 bg-white/10 text-[#faf7f2] hover:bg-white/15"
                  : "border-amber-300/35 bg-amber-400/15 text-amber-100 hover:bg-amber-400/25"
            }`}
          >
            {isMuted ? (
              <VolumeX className="size-3.5" aria-hidden />
            ) : audioUnlocked ? (
              <Volume2 className="size-3.5 text-emerald-300" aria-hidden />
            ) : (
              <BellRing className="size-3.5 text-amber-300" aria-hidden />
            )}
            <span className="hidden sm:inline">
              {isMuted ? "Sem som" : audioUnlocked ? "Som ativo" : "Autorizar som"}
            </span>
          </button>

          <span
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold ${
              live === "live"
                ? "border-emerald-400/25 bg-emerald-400/15 text-emerald-200"
                : "border-amber-400/25 bg-amber-400/15 text-amber-200"
            }`}
          >
            <span
              className={`size-2 rounded-full ${
                live === "live" ? "animate-pulse bg-emerald-400" : "bg-amber-400"
              }`}
              aria-hidden
            />
            {live === "live" ? "Em direto" : live === "connecting" ? "A ligar…" : "Sem ligação"}
          </span>

          <SignOutButton tone="kds" />
        </div>
      </header>

      {!isMuted && !audioUnlocked ? (
        <div
          role="region"
          aria-label="Autorização de áudio"
          className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300/30 bg-amber-400/15 px-4 py-3 text-[#faf7f2]"
        >
          <div className="flex items-center gap-3">
            <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-amber-400/20 text-amber-200">
              <BellRing className="size-4" aria-hidden />
            </div>
            <div>
              <p className="text-sm font-semibold text-[#faf7f2]">Ativar alerta sonoro de novos pedidos</p>
              <p className="text-xs text-[#faf7f2]/75">
                O navegador precisa de um toque para autorizar o som na cozinha.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void authorizeAudio()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#faf7f2] px-3.5 py-2 text-xs font-semibold text-[#122b22] shadow-sm transition hover:bg-[#f5f0e6]"
            >
              <Volume2 className="size-3.5" aria-hidden />
              Autorizar e testar som
            </button>
            <button
              type="button"
              onClick={() => writeSoundMuted(true)}
              className="rounded-xl px-3 py-2 text-xs font-medium text-[#faf7f2]/75 transition hover:bg-white/10 hover:text-[#faf7f2]"
            >
              Continuar sem som
            </button>
          </div>
        </div>
      ) : null}

      {view === "stock" && canStock && restaurantId ? (
        <div className="mx-auto w-full max-w-5xl flex-1 pb-6">
          <StockPanel restaurantId={restaurantId} />
        </div>
      ) : null}

      {view === "orders" ? (
        <div className="grid min-h-[calc(100vh-96px)] flex-1 grid-cols-1 gap-4 md:h-[calc(100vh-96px)] md:grid-cols-3">
          {columns.map((column) => {
            const cards = visibleOrders.filter((order) => order.status === column.status);
            return (
              <section
                key={column.status}
                className="flex min-h-[22rem] flex-col overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04] md:min-h-0"
              >
                <header className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-white/[0.03] px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <span className={`size-2.5 shrink-0 rounded-full ${column.dotClass}`} aria-hidden />
                    <h2 className="text-base font-semibold tracking-tight text-[#faf7f2]">{column.title}</h2>
                  </div>
                  <span
                    className={`min-w-7 rounded-full px-2.5 py-0.5 text-center text-xs font-semibold tabular-nums ${
                      cards.length > 0 ? column.badgeClass : "bg-white/10 text-[#faf7f2]/65"
                    }`}
                  >
                    {cards.length}
                  </span>
                </header>

                <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-3">
                  {cards.length === 0 ? (
                    <div className="flex flex-1 flex-col items-center justify-center gap-2.5 px-4 py-12 text-center">
                      <div className="grid size-11 place-items-center rounded-2xl border border-white/10 bg-white/[0.04]">
                        {columnEmptyIcon(column.status)}
                      </div>
                      <p className="text-sm font-medium text-[#faf7f2]/55">{column.emptyText}</p>
                    </div>
                  ) : (
                    cards.map((order) => {
                      const waitMinutes = now > 0 ? Math.floor((now - new Date(order.createdAt).getTime()) / 60000) : 0;
                      const urgent = column.status !== "READY" && waitMinutes >= 15;
                      return (
                        <article
                          key={order.id}
                          className="overflow-hidden rounded-2xl border border-[#122b22]/10 bg-[#faf7f2] text-[#122b22] shadow-lg"
                        >
                          <div className={`h-1.5 w-full ${column.barClass}`} aria-hidden />
                          <div className="p-4">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="inline-flex items-center rounded-lg bg-[#122b22] px-2.5 py-1 text-sm font-bold tracking-tight text-[#faf7f2]">
                                    Mesa {order.table.number}
                                  </span>
                                  <span className="font-mono text-xs font-semibold text-[#3d5246]">
                                    #{ticketCode(order.id)}
                                  </span>
                                </div>
                              </div>
                              <span
                                className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums ${
                                  urgent
                                    ? "bg-rose-100 text-rose-800 ring-1 ring-rose-300"
                                    : "bg-[#122b22]/8 text-[#3d5246]"
                                }`}
                              >
                                <Clock className="size-3" aria-hidden />
                                {elapsed(order.createdAt, now)}
                              </span>
                            </div>

                            <ul className="mt-3.5 space-y-2 border-y border-dashed border-[#122b22]/15 py-3">
                              {order.items.map((item, index) => (
                                <li key={`${order.id}-${index}`} className="flex items-start gap-2.5 text-sm leading-snug">
                                  <span className="mt-0.5 inline-flex min-w-7 shrink-0 justify-center rounded-md bg-[#122b22]/10 px-1.5 py-0.5 font-mono text-xs font-bold tabular-nums text-[#122b22]">
                                    {item.quantity}×
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <p className="font-semibold text-[#122b22]">{item.name}</p>
                                    {item.notes ? (
                                      <p className="mt-0.5 rounded-md bg-amber-100/90 px-2 py-0.5 text-xs font-medium text-amber-950">
                                        {item.notes}
                                      </p>
                                    ) : null}
                                  </div>
                                </li>
                              ))}
                            </ul>

                            {order.notes ? (
                              <p className="mt-3 rounded-xl border border-amber-300/60 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-950">
                                Nota do pedido: {order.notes}
                              </p>
                            ) : null}

                            <div className="mt-3 flex items-center justify-between text-xs text-[#3d5246]">
                              <span>
                                {order.items.reduce((sum, item) => sum + item.quantity, 0)}{" "}
                                {order.items.reduce((sum, item) => sum + item.quantity, 0) === 1 ? "artigo" : "artigos"}
                              </span>
                              <span className="font-semibold tabular-nums text-[#122b22]">{money(order.totalAmount)}</span>
                            </div>

                            <button
                              type="button"
                              disabled={pendingId === order.id}
                              onClick={() => void advance(order)}
                              className={`mt-3.5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold shadow-sm transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 ${column.buttonClass}`}
                            >
                              {column.action}
                              {column.status === "READY" ? (
                                <Check className="size-4" aria-hidden />
                              ) : (
                                <ArrowRight className="size-4" aria-hidden />
                              )}
                            </button>
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              </section>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

function normalizeOrder(value: unknown): KitchenOrder | null {
  if (!value || typeof value !== "object") return null;
  const order = value as {
    id?: unknown;
    status?: unknown;
    notes?: unknown;
    totalAmount?: unknown;
    createdAt?: unknown;
    updatedAt?: unknown;
    table?: { number?: unknown };
    items?: { name?: unknown; quantity?: unknown; unitPrice?: string | number; notes?: string | null }[];
  };
  if (typeof order.id !== "string" || typeof order.status !== "string" || typeof order.table?.number !== "number") {
    return null;
  }
  if (!["PENDING", "PREPARING", "READY", "DELIVERED"].includes(order.status)) return null;
  return {
    id: order.id,
    status: order.status as OrderStatus,
    notes: typeof order.notes === "string" ? order.notes : null,
    totalAmount: typeof order.totalAmount === "string" || typeof order.totalAmount === "number" ? order.totalAmount : 0,
    createdAt: typeof order.createdAt === "string" ? order.createdAt : new Date().toISOString(),
    updatedAt: typeof order.updatedAt === "string" ? order.updatedAt : new Date().toISOString(),
    table: { number: order.table.number },
    items: Array.isArray(order.items)
      ? order.items
          .filter((item) => typeof item.name === "string" && typeof item.quantity === "number")
          .map((item) => ({
            name: item.name as string,
            quantity: item.quantity as number,
            unitPrice: item.unitPrice,
            notes: item.notes,
          }))
      : [],
  };
}

function getOrCreateAudioContext(ref: { current: AudioContext | null }): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (ref.current && ref.current.state !== "closed") return ref.current;
  const AudioCtx =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  const ctx = new AudioCtx();
  ref.current = ctx;
  return ctx;
}

function scheduleKitchenChime(ctx: AudioContext) {
  const start = ctx.currentTime + 0.01;
  const notes = [
    { freq: 880, offset: 0, duration: 0.22 },
    { freq: 1174.66, offset: 0.16, duration: 0.34 },
  ];

  for (const note of notes) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(note.freq, start + note.offset);
    gain.gain.setValueAtTime(0.0001, start + note.offset);
    gain.gain.exponentialRampToValueAtTime(0.28, start + note.offset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + note.offset + note.duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start + note.offset);
    osc.stop(start + note.offset + note.duration + 0.02);
  }
}

async function unlockAndChime(ref: { current: AudioContext | null }, playTest: boolean): Promise<boolean> {
  try {
    const ctx = getOrCreateAudioContext(ref);
    if (!ctx) return false;
    if (ctx.state === "suspended") {
      await ctx.resume();
    }
    if (ctx.state !== "running") return false;
    if (playTest) scheduleKitchenChime(ctx);
    return true;
  } catch {
    return false;
  }
}

async function playOrderChime(ref: { current: AudioContext | null }): Promise<boolean> {
  return unlockAndChime(ref, true);
}
