"use client";

import { useDeferredValue, useEffect, useState, useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChefHat } from "lucide-react";
import { api, ApiError, kitchenSocketUrl } from "@/lib/api";
import { useErrorToast } from "@/lib/toast";
import { elapsed, money, ticketCode } from "@/lib/format";
import { queryKeys } from "@/lib/query-keys";
import { parseSession, readSessionRaw, subscribeSession } from "@/lib/session";
import { NEXT_STATUS, type KitchenOrder, type OrderStatus } from "@/lib/types";
import { SignOutButton } from "@/components/sign-out-button";
import { StockPanel } from "@/components/stock-panel";
import { Button } from "@/components/form-kit";

type Live = "connecting" | "live" | "offline";

const columns: { status: Exclude<OrderStatus, "DELIVERED">; title: string; hint: string; action: string; variant: "amber" | "primary" }[] = [
  { status: "PENDING", title: "Em Espera", hint: "Pending", action: "Começar Preparação", variant: "amber" },
  { status: "PREPARING", title: "Em Preparação", hint: "Preparing", action: "Marcar Pronto", variant: "amber" },
  { status: "READY", title: "Pronto a Servir", hint: "Ready", action: "Entregue", variant: "primary" },
];

export function KdsBoard() {
  const queryClient = useQueryClient();
  const [live, setLive] = useState<Live>("connecting");
  const [actionError, setError] = useState<string | null>(null);
  const [now, setNow] = useState(0);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [view, setView] = useState<"orders" | "stock">("orders");
  const sessionRaw = useSyncExternalStore(subscribeSession, () => readSessionRaw() ?? "", () => "");
  const session = parseSession(sessionRaw || null);
  const canStock = session?.user.role === "ADMIN" || session?.user.role === "KITCHEN";
  const restaurantId = session?.user.restaurantId ?? null;
  const ordersQuery = useQuery({
    queryKey: queryKeys.orders(restaurantId ?? ""),
    queryFn: () => api<KitchenOrder[]>(`/api/restaurants/${restaurantId}/orders`),
    enabled: Boolean(restaurantId),
  });
  const orders = (ordersQuery.data ?? []).map(normalizeOrder).filter((order): order is KitchenOrder => order !== null);
  const visibleOrders = useDeferredValue(orders);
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
      socket = new WebSocket(kitchenSocketUrl(restaurantId), [`bearer.${token}`]);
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
          beep();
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
    <div className="min-h-screen bg-[#070b14] px-4 py-4 text-slate-100">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="grid size-10 place-items-center rounded-2xl bg-emerald-500/15 text-emerald-300">
            <ChefHat className="size-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold">KDS Real-Time Terminal</h1>
            <p className="text-sm text-slate-400">Cozinha do restaurante. A plataforma não entra aqui.</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {canStock ? (
            <div className="flex rounded-full bg-white/5 p-1 text-xs">
              <button
                type="button"
                onClick={() => setView("orders")}
                className={`rounded-full px-3 py-1 ${view === "orders" ? "bg-emerald-500 text-slate-950" : "text-slate-300"}`}
              >
                Pedidos
              </button>
              <button
                type="button"
                onClick={() => setView("stock")}
                className={`rounded-full px-3 py-1 ${view === "stock" ? "bg-emerald-500 text-slate-950" : "text-slate-300"}`}
              >
                Stock
              </button>
            </div>
          ) : null}
          <span
            className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${
              live === "live" ? "bg-emerald-500/15 text-emerald-200" : "bg-white/5 text-slate-300"
            }`}
          >
            <span className={`size-2 rounded-full ${live === "live" ? "bg-emerald-400" : "bg-amber-400"}`} />
            {live === "live" ? "WebSocket Live" : live === "connecting" ? "A ligar" : "WebSocket offline"}
          </span>
          <SignOutButton />
        </div>
      </header>
      {view === "stock" && canStock && restaurantId ? <StockPanel restaurantId={restaurantId} /> : null}
      {view === "orders" ? <div className="grid gap-4 lg:grid-cols-3">
        {columns.map((column) => {
          const cards = visibleOrders.filter((order) => order.status === column.status);
          return (
            <section key={column.status} className="rounded-3xl border border-white/10 bg-[#101826] p-3">
              <header className="mb-3 flex items-center justify-between px-1">
                <div>
                  <h2 className="font-semibold">{column.title}</h2>
                  <p className="text-xs text-slate-500">{column.hint}</p>
                </div>
                <span className="grid size-7 place-items-center rounded-full bg-white/10 text-xs">{cards.length}</span>
              </header>
              <div className="space-y-3">
                {cards.map((order) => (
                  <article key={order.id} className="rounded-3xl border border-white/10 bg-[#0c1422] p-4">
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="text-2xl font-semibold">#{ticketCode(order.id)}</p>
                        <p className="text-sm text-slate-400">Mesa {order.table.number}</p>
                      </div>
                      <p className="text-sm text-amber-300">{elapsed(order.createdAt, now)}</p>
                    </div>
                    <ul className="mt-3 space-y-1 text-sm text-slate-300">
                      {order.items.map((item, index) => (
                        <li key={`${order.id}-${index}`}>
                          {item.quantity}× {item.name}
                          {item.notes ? <span className="text-slate-500"> — {item.notes}</span> : null}
                        </li>
                      ))}
                    </ul>
                    {order.notes ? <p className="mt-2 text-xs italic text-slate-400">{order.notes}</p> : null}
                    <p className="mt-2 text-sm text-slate-400">{money(order.totalAmount)}</p>
                    <Button
                      variant={column.variant}
                      className="mt-4 w-full"
                      disabled={pendingId === order.id}
                      onClick={() => void advance(order)}
                    >
                      {column.action}
                    </Button>
                  </article>
                ))}
              </div>
            </section>
          );
        })}
      </div> : null}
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

function beep() {
  try {
    const context = new AudioContext();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.frequency.value = 880;
    gain.gain.value = 0.04;
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.18);
    oscillator.onended = () => void context.close();
  } catch {
    // O browser só toca depois de um gesto. O cartão novo continua visível.
  }
}
