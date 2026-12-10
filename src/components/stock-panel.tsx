"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/api";
import { useErrorToast } from "@/lib/toast";
import { queryKeys } from "@/lib/query-keys";

type StockItem = {
  id: string;
  name: string;
  price: string | number;
  soldOut: boolean;
  availability?: "in" | "low" | "out";
};

type StockCategory = {
  id: string;
  name: string;
  soldOut: boolean;
  items: StockItem[];
};

export function StockPanel({ restaurantId }: { restaurantId: string }) {
  const queryClient = useQueryClient();
  const [actionError, setError] = useState<string | null>(null);
  const stockQuery = useQuery({
    queryKey: queryKeys.stock(restaurantId),
    queryFn: () => api<StockCategory[]>(`/api/public/menu/${restaurantId}`, { token: null }),
    staleTime: 60_000,
  });
  const categories = stockQuery.data ?? [];
  const error =
    actionError ??
    (stockQuery.error instanceof ApiError
      ? stockQuery.error.message
      : stockQuery.error
        ? "Não foi possível ler o menu."
        : null);
  useErrorToast(error);

  function writeStock(next: StockCategory[]) {
    queryClient.setQueryData(queryKeys.stock(restaurantId), next);
  }

  async function toggleCategory(category: StockCategory) {
    const soldOut = !category.soldOut;
    const previous = categories;
    writeStock(
      categories.map((entry) =>
        entry.id === category.id
          ? {
              ...entry,
              soldOut,
              items: entry.items.map((item) => ({
                ...item,
                availability: soldOut || item.soldOut ? "out" : "in",
              })),
            }
          : entry,
      ),
    );
    setError(null);
    try {
      await api(`/api/menu/categories/${category.id}/stock`, { method: "PATCH", body: { soldOut } });
    } catch (reason) {
      writeStock(previous);
      setError(reason instanceof ApiError ? reason.message : "Não foi possível atualizar a categoria.");
    }
  }

  async function toggleItem(item: StockItem) {
    const currentlyOut = item.soldOut || item.availability === "out";
    const soldOut = !currentlyOut;
    const previous = categories;
    writeStock(
      categories.map((category) => ({
        ...category,
        items: category.items.map((entry) =>
          entry.id === item.id ? { ...entry, soldOut, availability: soldOut ? "out" : "in" } : entry,
        ),
      })),
    );
    setError(null);
    try {
      await api(`/api/menu/items/${item.id}/stock`, { method: "PATCH", body: { soldOut } });
    } catch (reason) {
      writeStock(previous);
      setError(reason instanceof ApiError ? reason.message : "Não foi possível atualizar o prato.");
    }
  }

  if (stockQuery.isPending) return <p className="text-sm text-slate-400">A carregar o menu…</p>;

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-400">Marca categorias e pratos como esgotados. O preço fica no painel do gestor.</p>
      {categories.length === 0 ? <p className="text-sm text-slate-400">O menu público ainda não tem pratos.</p> : null}
      {categories.map((category) => (
        <section key={category.id} className="overflow-hidden rounded-3xl border border-white/10 bg-[#101826]">
          <StockRow
            variant="category"
            name={category.name}
            available={!category.soldOut}
            onToggle={() => void toggleCategory(category)}
          />
          <div className="space-y-2 p-3">
            {category.items.map((item) => {
              const soldOut = category.soldOut || item.soldOut || item.availability === "out";
              const low = !soldOut && item.availability === "low";
              return (
                <StockRow
                  key={item.id}
                  variant="item"
                  name={item.name}
                  available={!soldOut}
                  low={low}
                  locked={category.soldOut}
                  onToggle={() => void toggleItem(item)}
                />
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

function StockRow({
  variant,
  name,
  available,
  low = false,
  locked = false,
  onToggle,
}: {
  variant: "category" | "item";
  name: string;
  available: boolean;
  low?: boolean;
  locked?: boolean;
  onToggle: () => void;
}) {
  const category = variant === "category";
  const status = available ? (low ? "poucas unidades" : "disponível") : "esgotado";

  return (
    <button
      type="button"
      role="switch"
      aria-checked={available}
      aria-label={`${category ? "Categoria" : "Prato"} ${name}, ${status}`}
      disabled={locked}
      onClick={onToggle}
      className={`flex w-full items-center justify-between gap-4 border-l-4 text-left transition active:brightness-110 disabled:cursor-not-allowed ${
        category ? "min-h-[4.75rem] px-4 py-3" : "min-h-16 rounded-2xl px-4 py-3"
      } ${
        available
          ? category
            ? "border-l-amber-400 bg-white/[0.08]"
            : low
              ? "border-l-amber-400 bg-[#0c1422]"
              : "border-l-transparent bg-[#0c1422]"
          : category
            ? "border-l-rose-700 bg-rose-200 text-rose-950"
            : "border-l-rose-300 bg-rose-100 text-rose-950"
      }`}
    >
      <span className="min-w-0">
        {category ? <span className={`block text-xs font-semibold uppercase tracking-wide ${available ? "text-amber-200/90" : "text-rose-800"}`}>Categoria</span> : null}
        <span className={`block truncate font-semibold ${category ? "text-xl" : "text-lg"}`}>{name}</span>
        {low ? <span className="mt-0.5 block text-xs font-semibold text-amber-300">Poucas unidades</span> : null}
      </span>
      <StockToggle on={available} size={category ? "category" : "item"} />
    </button>
  );
}

function StockToggle({ on, size }: { on: boolean; size: "category" | "item" }) {
  const category = size === "category";
  return (
    <span
      aria-hidden
      className={`relative shrink-0 rounded-full shadow-inner ${category ? "h-12 w-[5.25rem]" : "h-11 w-[4.75rem]"} ${
        on ? (category ? "bg-amber-400" : "bg-emerald-500") : "bg-rose-700"
      }`}
    >
      <span
        className={`absolute top-1 left-1 rounded-full bg-white shadow-md transition-transform ${category ? "size-10" : "size-9"} ${
          on ? (category ? "translate-x-9" : "translate-x-8") : "translate-x-0"
        }`}
      />
    </span>
  );
}
