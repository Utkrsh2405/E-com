"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import { rowAction, rowActionDanger } from "@/components/ui/content";
import { deleteMarket, setMarketActive, setPrimaryMarket, type RowResult } from "./actions";

export function MarketRowActions({ id, name, isPrimary, isActive, currency, baseCurrency }: { id: string; name: string; isPrimary: boolean; isActive: boolean; currency: string; baseCurrency: string }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<RowResult | null>(null);
  const router = useRouter();

  const run = (fn: () => Promise<RowResult>, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    setMsg(null);
    start(async () => {
      const r = await fn();
      setMsg(r);
      if (r.ok) router.refresh();
    });
  };

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap items-center justify-end gap-0.5">
        <Link href={`/admin/settings/markets/${id}`} className={rowAction}>
          Edit
        </Link>
        {!isPrimary && isActive && (
          <button
            type="button"
            className={rowAction}
            disabled={pending}
            onClick={() =>
              run(
                () => setPrimaryMarket(id),
                currency !== baseCurrency
                  ? `Make ${name} the primary market? The store base currency changes from ${baseCurrency} to ${currency}. Existing catalog prices are NOT converted - review them afterwards.`
                  : `Make ${name} the primary market?`,
              )
            }
          >
            Make primary
          </button>
        )}
        {!isPrimary && (
          <button type="button" className={rowAction} disabled={pending} onClick={() => run(() => setMarketActive(id, !isActive))}>
            {isActive ? "Deactivate" : "Activate"}
          </button>
        )}
        {!isPrimary && (
          <button
            type="button"
            className={rowActionDanger}
            disabled={pending}
            onClick={() => run(() => deleteMarket(id), `Delete market "${name}" and all its explicit prices? This cannot be undone.`)}
          >
            Delete
          </button>
        )}
      </div>
      {msg && (
        <p role="status" className={msg.error ? "text-xs text-danger" : "text-xs text-success"}>
          {msg.error ?? msg.ok}
        </p>
      )}
    </div>
  );
}

export function CreateDefaultButton({ action }: { action: () => Promise<RowResult> }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<RowResult | null>(null);
  const router = useRouter();
  return (
    <div className="flex flex-col items-center gap-2">
      <Button
        variant="primary"
        loading={pending}
        onClick={() =>
          start(async () => {
            const r = await action();
            setMsg(r);
            if (r.ok) router.refresh();
          })
        }
      >
        Create default market for India (INR)
      </Button>
      {msg?.error && <p role="alert" className="text-xs text-danger">{msg.error}</p>}
    </div>
  );
}
