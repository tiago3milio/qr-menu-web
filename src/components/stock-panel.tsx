"use client";

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Search, X } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { notifySuccess } from "@/lib/notify";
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

type StockFilter = "all" | "soldOut";

function isItemSoldOut(category: StockCategory, item: StockItem) {
  return category.soldOut || item.soldOut || item.availability === "out";
}

export function StockPanel({ restaurantId }: { restaurantId: string }) {
  const queryClient = useQueryClient();
  const [actionError, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<StockFilter>("all");

  const stockQuery = useQuery({
    queryKey: queryKeys.stock(restaurantId),
    queryFn: () => api<StockCategory[]>(`/api/public/menu/${restaurantId}`, { token: null }),
    staleTime: 60_000,
  });
  const categories = useMemo(() => stockQuery.data ?? [], [stockQuery.data]);
  const error =
    actionError ??
    (stockQuery.error instanceof ApiError
      ? stockQuery.error.message
      : stockQuery.error
        ? "Não foi possível ler o menu."
        : null);
  useErrorToast(error);

  const soldOutCount = useMemo(
    () =>
      categories.reduce(
        (total, category) => total + category.items.filter((item) => isItemSoldOut(category, item)).length,
        0,
      ),
    [categories],
  );

  const filteredCategories = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return categories
      .map((category) => {
        const categoryMatches = normalized ? category.name.toLowerCase().includes(normalized) : false;
        const matchingItems = category.items.filter((item) => {
          const soldOut = isItemSoldOut(category, item);
          if (filter === "soldOut" && !soldOut) return false;
          if (!normalized) return true;
          return categoryMatches || item.name.toLowerCase().includes(normalized);
        });

        const includeCategory =
          matchingItems.length > 0 ||
          (category.items.length === 0 &&
            (filter === "all" || category.soldOut) &&
            (!normalized || categoryMatches));

        if (!includeCategory) return null;
        return { ...category, items: matchingItems };
      })
      .filter((entry): entry is StockCategory => entry !== null);
  }, [categories, filter, query]);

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
      notifySuccess(soldOut ? `Categoria "${category.name}" ocultada.` : `Categoria "${category.name}" ativa.`);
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
      notifySuccess(soldOut ? `"${item.name}" marcado como esgotado.` : `"${item.name}" disponível.`);
    } catch (reason) {
      writeStock(previous);
      setError(reason instanceof ApiError ? reason.message : "Não foi possível atualizar o prato.");
    }
  }

  if (stockQuery.isPending) {
    return (
      <div className="space-y-3">
        <div className="h-12 animate-pulse rounded-2xl border border-white/10 bg-white/[0.04]" />
        <div className="h-44 animate-pulse rounded-2xl border border-white/10 bg-white/[0.04]" />
      </div>
    );
  }

  const hasFilters = Boolean(query.trim()) || filter === "soldOut";

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3">
        <p className="text-sm text-[#faf7f2]/75">Ativa ou desativa a disponibilidade na ementa em tempo real.</p>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-md">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[#faf7f2]/45"
              aria-hidden
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Procurar prato ou categoria..."
              aria-label="Procurar prato ou categoria"
              className="h-11 w-full rounded-xl border border-white/15 bg-white/[0.06] pr-9 pl-10 text-sm text-[#faf7f2] placeholder:text-[#faf7f2]/45 outline-none transition focus:border-emerald-400/50 focus:bg-white/[0.09] focus:ring-2 focus:ring-emerald-400/20"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Limpar pesquisa"
                className="absolute top-1/2 right-2.5 grid size-6 -translate-y-1/2 place-items-center rounded-full text-[#faf7f2]/60 transition hover:bg-white/10 hover:text-[#faf7f2]"
              >
                <X className="size-3.5" aria-hidden />
              </button>
            ) : null}
          </div>

          <div
            role="group"
            aria-label="Filtrar stock"
            className="inline-flex self-start rounded-xl border border-white/15 bg-white/[0.06] p-1 sm:self-auto"
          >
            <button
              type="button"
              onClick={() => setFilter("all")}
              aria-pressed={filter === "all"}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                filter === "all"
                  ? "bg-[#faf7f2] text-[#122b22] shadow-sm"
                  : "text-[#faf7f2]/75 hover:text-[#faf7f2]"
              }`}
            >
              Todos
            </button>
            <button
              type="button"
              onClick={() => setFilter("soldOut")}
              aria-pressed={filter === "soldOut"}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                filter === "soldOut"
                  ? "bg-[#faf7f2] text-[#122b22] shadow-sm"
                  : "text-[#faf7f2]/75 hover:text-[#faf7f2]"
              }`}
            >
              Esgotados
              {soldOutCount > 0 ? (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] leading-none tabular-nums ${
                    filter === "soldOut"
                      ? "bg-rose-600/15 text-rose-800"
                      : "bg-rose-400/20 text-rose-200"
                  }`}
                >
                  {soldOutCount}
                </span>
              ) : null}
            </button>
          </div>
        </div>
      </div>

      {categories.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-white/[0.04] px-6 py-12 text-center">
          <p className="text-sm text-[#faf7f2]/70">O menu público ainda não tem pratos.</p>
        </div>
      ) : filteredCategories.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/[0.04] px-6 py-12 text-center">
          {filter === "soldOut" && !query.trim() ? (
            <>
              <CheckCircle2 className="size-6 text-emerald-300/80" aria-hidden />
              <p className="text-sm font-medium text-[#faf7f2]">Tudo disponível na ementa</p>
              <p className="text-xs text-[#faf7f2]/60">Nenhum prato ou categoria está marcado como esgotado.</p>
            </>
          ) : (
            <>
              <p className="text-sm font-medium text-[#faf7f2]">Nenhum resultado encontrado</p>
              <p className="text-xs text-[#faf7f2]/60">
                Não encontrámos pratos nem categorias para &ldquo;{query.trim()}&rdquo;.
              </p>
            </>
          )}
          {hasFilters ? (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setFilter("all");
              }}
              className="mt-2 rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-[#faf7f2] transition hover:bg-white/15"
            >
              Mostrar todos
            </button>
          ) : null}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredCategories.map((category) => {
            const fullCategory = categories.find((entry) => entry.id === category.id) ?? category;
            const totalItems = fullCategory.items.length;
            const availableItems = fullCategory.items.filter((item) => !isItemSoldOut(fullCategory, item)).length;

            return (
              <section
                key={category.id}
                className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04]"
              >
                <div className="border-b border-white/10 bg-black/20">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={!category.soldOut}
                    aria-label={`Categoria ${category.name}, ${category.soldOut ? "esgotada" : "ativa"}`}
                    onClick={() => void toggleCategory(fullCategory)}
                    className="flex min-h-[60px] w-full items-center justify-between gap-4 px-4 py-3 text-left transition hover:bg-white/[0.03] active:bg-white/[0.06]"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2
                          className={`truncate text-base font-semibold text-[#faf7f2] sm:text-lg ${
                            category.soldOut ? "opacity-60" : ""
                          }`}
                        >
                          {category.name}
                        </h2>
                        <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#faf7f2]/70">
                          {availableItems}/{totalItems} disponíveis
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[#faf7f2]/55">
                        {category.soldOut ? "Ativar categoria na ementa" : "Ocultar categoria inteira"}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                          category.soldOut
                            ? "bg-rose-400/15 text-rose-200 ring-1 ring-rose-400/25"
                            : "bg-emerald-400/15 text-emerald-200 ring-1 ring-emerald-400/25"
                        }`}
                      >
                        {category.soldOut ? "Esgotado" : "Categoria ativa"}
                      </span>
                      <StockToggle on={!category.soldOut} />
                    </div>
                  </button>
                </div>

                {category.items.length > 0 ? (
                  <div className="divide-y divide-white/10">
                    {category.items.map((item) => {
                      const soldOut = isItemSoldOut(fullCategory, item);
                      const low = !soldOut && item.availability === "low";
                      return (
                        <StockItemRow
                          key={item.id}
                          name={item.name}
                          available={!soldOut}
                          low={low}
                          locked={fullCategory.soldOut}
                          onToggle={() => void toggleItem(item)}
                        />
                      );
                    })}
                  </div>
                ) : (
                  <p className="px-4 py-3 text-xs text-[#faf7f2]/50">Sem pratos nesta categoria.</p>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

function StockItemRow({
  name,
  available,
  low = false,
  locked = false,
  onToggle,
}: {
  name: string;
  available: boolean;
  low?: boolean;
  locked?: boolean;
  onToggle: () => void;
}) {
  const status = available ? (low ? "poucas unidades" : "disponível") : "esgotado";

  return (
    <button
      type="button"
      role="switch"
      aria-checked={available}
      aria-label={`Prato ${name}, ${status}`}
      disabled={locked}
      onClick={onToggle}
      className="flex min-h-[56px] w-full items-center justify-between gap-4 px-4 py-3 text-left transition hover:bg-white/[0.04] active:bg-white/[0.07] disabled:cursor-not-allowed disabled:hover:bg-transparent"
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`truncate text-sm font-medium text-[#faf7f2] sm:text-base ${
              available ? "" : "opacity-60"
            }`}
          >
            {name}
          </span>
          {low ? (
            <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[11px] font-semibold text-amber-200 ring-1 ring-amber-400/25">
              Poucas unidades
            </span>
          ) : null}
        </div>
        {locked ? <p className="mt-0.5 text-xs text-[#faf7f2]/45">Oculto pela categoria</p> : null}
      </div>

      <div className="flex shrink-0 items-center gap-3">
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
            available
              ? "bg-emerald-400/15 text-emerald-200 ring-1 ring-emerald-400/25"
              : "bg-rose-400/15 text-rose-200 ring-1 ring-rose-400/25"
          }`}
        >
          {available ? "Disponível" : "Esgotado"}
        </span>
        <StockToggle on={available} disabled={locked} />
      </div>
    </button>
  );
}

function StockToggle({ on, disabled = false }: { on: boolean; disabled?: boolean }) {
  return (
    <span
      aria-hidden
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors ${
        disabled ? "opacity-45" : ""
      } ${on ? "bg-emerald-500" : "bg-rose-400/35 ring-1 ring-rose-300/30"}`}
    >
      <span
        className={`size-5 rounded-full bg-[#faf7f2] shadow-sm transition-transform ${
          on ? "translate-x-5" : "translate-x-0"
        }`}
      />
    </span>
  );
}
