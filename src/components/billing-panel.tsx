"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CreditCard } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { useErrorToast } from "@/lib/toast";
import { notifyError } from "@/lib/notify";
import { money } from "@/lib/format";
import { queryKeys } from "@/lib/query-keys";
import { SubmitLabel } from "@/components/submit-label";
import { Button as UiButton } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/dashboard/badge";
import { DataTable } from "@/components/dashboard/data-table";
import { EmptyState } from "@/components/empty-state";

type BillingSnapshot = {
  plan: string;
  subscriptionStatus: "NONE" | "INCOMPLETE" | "ACTIVE" | "PAST_DUE" | "CANCELED";
  stripeLinked: boolean;
  plans: { code: string; name: string; description: string; monthlyAmount: string }[];
};

const STATUS_META = {
  NONE: { label: "Sem subscrição", tone: "slate" as const },
  INCOMPLETE: { label: "Por concluir", tone: "sky" as const },
  ACTIVE: { label: "Ativa", tone: "emerald" as const },
  PAST_DUE: { label: "Em atraso", tone: "amber" as const },
  CANCELED: { label: "Cancelada", tone: "rose" as const },
};

export function BillingPanel() {
  const billingQuery = useQuery({
    queryKey: queryKeys.billing,
    queryFn: () => api<BillingSnapshot>("/api/billing/me"),
  });
  const queryClient = useQueryClient();
  const snapshot = billingQuery.data ?? null;
  const notice = useSyncExternalStore(subscribeBillingNotice, readBillingNotice, () => "");
  const [busy, setBusy] = useState(false);
  useErrorToast(
    billingQuery.error instanceof ApiError
      ? billingQuery.error.message
      : billingQuery.error
        ? "Não foi possível ler a faturação."
        : null,
  );
  useEffect(() => {
    const confirming = new URLSearchParams(window.location.search).get("billing") === "success";
    let cancelled = false;
    void (async () => {
      try {
        await api("/api/billing/sync", { method: "POST" });
        if (!cancelled) await queryClient.invalidateQueries({ queryKey: queryKeys.billing });
      } catch (reason) {
        if (!cancelled && confirming) {
          notifyError(reason instanceof ApiError ? reason.message : "Não foi possível confirmar a subscrição.");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [queryClient]);

  async function subscribe() {
    setBusy(true);
    try {
      const result = await api<{ url: string }>("/api/billing/checkout", { method: "POST" });
      window.location.assign(result.url);
    } catch (reason) {
      notifyError(reason instanceof ApiError ? reason.message : "Não foi possível abrir o pagamento.");
      setBusy(false);
    }
  }

  async function portal() {
    setBusy(true);
    try {
      const result = await api<{ url: string }>("/api/billing/portal", { method: "POST" });
      window.location.assign(result.url);
    } catch (reason) {
      notifyError(reason instanceof ApiError ? reason.message : "Não foi possível abrir o portal.");
      setBusy(false);
    }
  }

  if (billingQuery.isPending) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-40 w-full rounded-xl" />
      </div>
    );
  }

  if (!snapshot) {
    return (
      <EmptyState
        icon={CreditCard}
        title="Faturação indisponível"
        description="Não foi possível ler o estado da subscrição."
      />
    );
  }

  const status = STATUS_META[snapshot.subscriptionStatus];
  const managed = snapshot.stripeLinked && (snapshot.subscriptionStatus === "ACTIVE" || snapshot.subscriptionStatus === "PAST_DUE");

  return (
    <div className="space-y-4">
      {notice ? <p className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-100">{notice}</p> : null}

      <article className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0c121c] p-4">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-slate-500">Estado do pagamento</p>
          <div className="mt-2 flex items-center gap-2">
            <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
            <span className="text-sm text-slate-400">{snapshot.plan || "Plano mensal"}</span>
          </div>
        </div>
        <UiButton disabled={busy} onClick={() => void (managed ? portal() : subscribe())}>
          <SubmitLabel
            loading={busy}
            idle={managed ? "Gerir faturação" : "Subscrever"}
            busy={managed ? "A abrir…" : "A abrir o Stripe…"}
          />
        </UiButton>
      </article>

      <DataTable
        columns={[
          { key: "plano", header: "Plano" },
          { key: "preco", header: "Preço", align: "right" },
          { key: "estado", header: "Estado" },
          { key: "acoes", header: "", align: "right", className: "w-36" },
        ]}
        rows={(snapshot.plans.length ? snapshot.plans : [{ code: "ESSENCIAL", name: "Mensal", description: "—", monthlyAmount: "0" }]).map(
          (plan) => ({
            id: plan.code,
            cells: {
              plano: (
                <div>
                  <p className="text-sm font-medium text-slate-100">{plan.name}</p>
                  <p className="text-xs text-slate-500">{plan.description}</p>
                </div>
              ),
              preco: <span className="tabular-nums text-sm">{money(plan.monthlyAmount)} / mês</span>,
              estado: <StatusBadge tone={status.tone}>{status.label}</StatusBadge>,
              acoes: (
                <div className="flex justify-end">
                  <UiButton size="sm" variant="outline" disabled={busy} onClick={() => void (managed ? portal() : subscribe())}>
                    <SubmitLabel loading={busy} idle={managed ? "Portal" : "Subscrever"} busy="…" />
                  </UiButton>
                </div>
              ),
            },
          }),
        )}
        emptyTitle="Sem planos disponíveis"
        emptyDescription="Os planos da plataforma aparecem aqui quando o Stripe estiver configurado."
        pageSize={5}
      />
    </div>
  );
}

function subscribeBillingNotice() {
  return () => undefined;
}

function readBillingNotice() {
  const billing = new URLSearchParams(window.location.search).get("billing");
  if (billing === "success") return "Pagamento confirmado. A subscrição fica ativa quando o Stripe a aceita.";
  if (billing === "cancel") return "O pagamento foi cancelado.";
  return "";
}
