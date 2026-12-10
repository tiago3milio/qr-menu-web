"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Star } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import { STATUS_LABEL, type PublicOrder } from "@/lib/types";
import { Button } from "@/components/form-kit";

export function OrderTracker({ order }: { order: PublicOrder }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(true);
  const [score, setScore] = useState(0);
  const [saving, setSaving] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const steps: PublicOrder["status"][] = ["PENDING", "PREPARING", "READY", "DELIVERED"];
  const current = steps.indexOf(order.status);
  const delivered = order.status === "DELIVERED";
  const saved = order.review ?? null;

  async function sendReview() {
    if (!saved && score < 1) {
      setReviewError("Dá uma nota de 1 a 5.");
      return;
    }
    setSaving(true);
    setReviewError(null);
    try {
      await api(`/api/public/orders/${order.publicToken}/review`, { body: { atendimento: score }, token: null });
      await queryClient.invalidateQueries({ queryKey: queryKeys.publicOrder(order.publicToken) });
    } catch (reason) {
      setReviewError(reason instanceof ApiError ? reason.message : "Não foi possível guardar a avaliação.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-3xl border border-emerald-400/30 bg-emerald-500/10 p-4">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between gap-3 text-left"
      >
        <p className="text-sm font-semibold">
          Pedido Mesa {order.table.number} - {STATUS_LABEL[order.status]}
        </p>
        <ChevronDown className={`size-5 shrink-0 text-emerald-800 transition dark:text-emerald-200 ${open ? "" : "-rotate-180"}`} />
      </button>
      {open ? (
        <>
          <ul className="mt-3 space-y-1 text-sm text-gray-800 dark:text-slate-200">
            {order.items.map((item, index) => (
              <li key={`${item.name}-${index}`}>
                {item.quantity}× {item.name}
                {item.notes ? <span className="text-gray-500"> — {item.notes}</span> : null}
              </li>
            ))}
          </ul>
          <ol className="mt-3 grid grid-cols-4 gap-1 text-[10px] text-gray-600 dark:text-slate-300">
            {steps.map((step, index) => (
              <li key={step} className={index <= current ? "text-emerald-800 dark:text-emerald-200" : ""}>
                <span className={`mb-1 block h-1 rounded-full ${index <= current ? "bg-emerald-400" : "bg-gray-200 dark:bg-white/10"}`} />
                {STATUS_LABEL[step]}
              </li>
            ))}
          </ol>
          {delivered ? (
            <div className="mt-4 space-y-2 border-t border-gray-200 pt-3 dark:border-white/10">
              <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800 dark:text-emerald-200">Avaliação sobre o atendimento</p>
              <ScoreRow label="Avaliação sobre o atendimento" value={saved?.atendimento ?? score} readOnly={Boolean(saved)} onChange={setScore} hideLabel />
              {saved ? <p className="text-xs text-gray-600 dark:text-slate-300">Obrigado. Esta nota já ficou registada.</p> : null}
              {reviewError ? <p className="text-xs text-rose-600 dark:text-rose-200">{reviewError}</p> : null}
              {saved ? null : (
                <Button className="w-full" disabled={saving} onClick={() => void sendReview()}>
                  {saving ? "A enviar…" : "Enviar avaliação"}
                </Button>
              )}
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  );
}

function ScoreRow({
  label,
  value,
  readOnly,
  onChange,
  hideLabel = false,
}: {
  label: string;
  value: number;
  readOnly: boolean;
  onChange: (value: number) => void;
  hideLabel?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      {hideLabel ? null : <span className="text-xs text-gray-800 dark:text-slate-200">{label}</span>}
      <span className="flex">
        {[1, 2, 3, 4, 5].map((score) => (
          <button
            key={score}
            type="button"
            aria-label={`${label}: ${score} de 5`}
            disabled={readOnly}
            onClick={() => onChange(score)}
            className="p-0.5 disabled:cursor-default"
          >
            <Star className={`size-4 ${score <= value ? "fill-amber-300 text-amber-300" : "text-slate-500"}`} />
          </button>
        ))}
      </span>
    </div>
  );
}
