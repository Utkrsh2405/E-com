"use client";

import { useState, useTransition } from "react";
import { setOrderStatusInline } from "@/lib/orders/actions";
import { StatusBadge } from "@/components/ui/sales";
import { allowedManualTransitions, type OrderStatusValue } from "@/lib/orders/transitions";

type Props = {
  orderId: string;
  status: string;
  paymentMethod: string | null;
  hasCapturedPayment: boolean;
  canWrite: boolean;
};

/** Compact per-row status control for the orders list: read-only badge for viewers, a select
 * that calls setOrderStatusInline for writers, with a visible saving/error state. */
export function InlineStatus({ orderId, status, paymentMethod, hasCapturedPayment, canWrite }: Props) {
  const [current, setCurrent] = useState(status);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  if (!canWrite) return <StatusBadge status={current} />;

  const options = allowedManualTransitions(current, paymentMethod, hasCapturedPayment);
  if (options.length === 0) {
    return <StatusBadge status={current} />;
  }

  function onChange(next: string) {
    if (!next || next === current) return;
    setError(null);
    const prev = current;
    setCurrent(next);
    startTransition(async () => {
      const res = await setOrderStatusInline(orderId, next as OrderStatusValue as "PAID" | "FULFILLED");
      if (!res.ok) {
        setCurrent(prev);
        setError(res.message);
      }
    });
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <StatusBadge status={current} />
        <select
          aria-label="Change order status"
          className="h-7 rounded-lg border border-border-strong bg-surface px-1.5 text-xs disabled:opacity-50"
          disabled={pending}
          value=""
          onChange={(e) => onChange(e.target.value)}
        >
          <option value="">{pending ? "Saving…" : "Set status…"}</option>
          {options.map((o) => (
            <option key={o} value={o}>{o.charAt(0) + o.slice(1).toLowerCase()}</option>
          ))}
        </select>
      </div>
      {error && <span className="text-[11px] text-danger">{error}</span>}
    </div>
  );
}
