"use client";

import { useState } from "react";
import { quickEditVariant } from "@/lib/products/bulk-actions";
import { paiseToRupees } from "@/lib/products/schema";

/** Inline price/stock editor for single-variant products with optimistic UI and rollback on error. */
export function QuickCell({ variantId, kind, value, onSaved, disabled }: {
  variantId: string;
  kind: "price" | "stock";
  /** price in paise or stock units */
  value: number;
  onSaved: (v: number) => void;
  disabled?: boolean;
}) {
  const shown = kind === "price" ? paiseToRupees(value) : String(value);
  const [draft, setDraft] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function commit() {
    const d = draft;
    setDraft(null);
    if (d === null || d.trim() === shown) return;
    setErr("");
    const prev = value;
    setBusy(true);
    try {
      const res = await quickEditVariant(
        kind === "price" ? { variantId, price: d.trim() } : { variantId, stockFrom: prev, stockTo: Number(d.trim()) },
      );
      if (res.ok) onSaved(kind === "price" ? res.pricePaise : res.stock);
      else setErr(res.error);
    } catch {
      setErr("Update failed");
    } finally {
      setBusy(false);
    }
  }

  const invalid = draft !== null && (kind === "price" ? !/^\d{1,7}(\.\d{1,2})?$/.test(draft.trim()) : !/^\d{1,7}$/.test(draft.trim()));
  return (
    <div className="inline-block text-right">
      <input
        aria-label={kind === "price" ? "Price" : "Stock"}
        inputMode={kind === "price" ? "decimal" : "numeric"}
        disabled={disabled}
        readOnly={busy}
        aria-busy={busy || undefined}
        value={draft ?? shown}
        aria-invalid={invalid || err ? true : undefined}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => (invalid ? setDraft(null) : void commit())}
        onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setDraft(null); }}
        style={{ width: `calc(${Math.max(3, (draft ?? shown).length)}ch + ${kind === "price" ? 0.4 : 0.9}rem)` }}
        className={`h-8 rounded-md border bg-transparent px-1.5 text-right text-sm tabular-nums transition-colors hover:border-border-strong focus:border-ring focus:outline-2 focus:outline-ring ${invalid || err ? "border-danger" : "border-transparent"} ${busy ? "opacity-60" : ""}`}
      />
      {err && <p role="alert" className="max-w-32 text-[11px] text-danger">{err}</p>}
    </div>
  );
}
