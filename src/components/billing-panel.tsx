"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, CreditCard } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { useErrorToast } from "@/lib/toast";
import { notifyError } from "@/lib/notify";
import { money } from "@/lib/format";
import { queryKeys } from "@/lib/query-keys";
import { SubmitLabel } from "@/components/submit-label";
import { StatusBadge } from "@/components/dashboard/badge";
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

const PLAN_BENEFITS = [
  "Ementa e QR por mesa",
  "Pedidos em tempo real na cozinha",
  "Equipa com funções gestor e cozinha",
  "Suporte por email",
];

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
        <div className="dashboard-card h-24 animate-pulse rounded-xl" />
        <div className="dashboard-card h-48 animate-pulse rounded-xl" />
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
  const plans = snapshot.plans.length
    ? snapshot.plans
    : [{ code: "ESSENCIAL", name: "Plano mensal", description: "Acesso completo à plataforma", monthlyAmount: "0" }];

  return (
    <div className="space-y-4">
      {notice ? (
        <p className="rounded-xl border border-emerald-600/20 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">{notice}</p>
      ) : null}

      <article className="dashboard-card rounded-xl p-4">
        <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--ink-soft)]">Estado do pagamento</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
          <span className="text-sm text-[var(--ink-soft)]">{snapshot.plan || "Plano mensal"}</span>
        </div>
      </article>

      {plans.map((plan) => (
        <article key={plan.code} className="dashboard-card rounded-2xl p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-[var(--ink)]">{plan.name}</p>
              <p className="mt-1 text-xs text-[var(--ink-soft)]">{plan.description}</p>
              <p className="mt-3 text-2xl font-semibold tabular-nums text-[var(--ink)]">
                {money(plan.monthlyAmount)}
                <span className="text-sm font-normal text-[var(--ink-soft)]"> / mês</span>
              </p>
            </div>
            {managed ? (
              <button type="button" className="dashboard-btn-secondary text-sm" disabled={busy} onClick={() => void portal()}>
                <SubmitLabel loading={busy} idle="Gerir faturação" busy="A abrir…" />
              </button>
            ) : (
              <button type="button" className="dashboard-btn-forest text-sm" disabled={busy} onClick={() => void subscribe()}>
                <SubmitLabel loading={busy} idle="Subscrever plano" busy="A abrir o Stripe…" />
              </button>
            )}
          </div>
          <ul className="mt-5 grid gap-2 sm:grid-cols-2">
            {PLAN_BENEFITS.map((line) => (
              <li key={line} className="flex items-start gap-2 text-sm text-[var(--ink-soft)]">
                <Check className="mt-0.5 size-4 shrink-0 text-[var(--forest)]" aria-hidden />
                {line}
              </li>
            ))}
          </ul>
        </article>
      ))}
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