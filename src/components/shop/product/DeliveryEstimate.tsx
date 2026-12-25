"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { estimateDelivery, type DeliveryResult } from "@/lib/shop/delivery-actions";
import { useProductState } from "./ProductState";

/** Shipping + delivery estimate for the detected country; PIN-code checker for India. */
export function DeliveryEstimate({ country }: { country: string }) {
  const { variant, qty, product } = useProductState();
  const [pin, setPin] = useState("");
  const [res, setRes] = useState<DeliveryResult | null>(null);
  const [pending, start] = useTransition();
  const ran = useRef<string>("");

  const variantId = variant?.id ?? "";
  const run = (postalCode?: string) => {
    if (!variantId) return;
    start(async () => setRes(await estimateDelivery({ variantId, qty, postalCode })));
  };

  // Auto-estimate by country once per variant (no postal code needed).
  useEffect(() => {
    if (!variantId || ran.current === variantId || !product.requiresShipping) return;
    ran.current = variantId;
    start(async () => setRes(await estimateDelivery({ variantId, qty: 1 })));
  }, [variantId, product.requiresShipping]);

  if (!product.requiresShipping) return null;
  const isIN = country === "IN";

  return (
    <section aria-label="Delivery estimate" className="rounded-xl border border-border bg-surface p-4 text-sm text-text">
      <h3 className="mb-2 font-medium">Delivery</h3>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          run(pin.trim() || undefined);
        }}
      >
        <label className="sr-only" htmlFor="delivery-pin">{isIN ? "PIN code" : "Postal code"}</label>
        <input id="delivery-pin" value={pin} onChange={(e) => setPin(e.target.value)} inputMode={isIN ? "numeric" : "text"} maxLength={isIN ? 6 : 12} placeholder={isIN ? "Enter PIN code" : "Postal code (optional)"} className="h-10 min-w-0 flex-1 rounded-lg border border-border-strong bg-transparent px-3" />
        <button type="submit" disabled={pending} className="h-10 rounded-lg border border-border-strong px-4 font-medium hover:bg-surface-muted disabled:opacity-50">
          {pending ? "Checking…" : "Check"}
        </button>
      </form>
      <div role="status" aria-live="polite" className="mt-2 space-y-1">
        {res?.message && <p className={res.ok ? "text-muted" : "text-danger"}>{res.message}</p>}
        {res?.options.map((o) => (
          <p key={o.name} className="flex flex-wrap justify-between gap-x-3">
            <span>
              <span className="font-medium">{o.name}</span>
              {(o.range || o.eta) && <span className="text-muted"> · {o.range ? `Arrives ${o.range}` : o.eta}</span>}
              {o.cod && <span className="text-muted"> · COD available</span>}
            </span>
            <span className={o.free ? "font-medium text-success" : ""}>{o.price}</span>
          </p>
        ))}
      </div>
    </section>
  );
}
