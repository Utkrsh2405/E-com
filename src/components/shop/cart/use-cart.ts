"use client";

import { useCallback, useRef, useState } from "react";
import {
  addToCartQuoted,
  applyDiscountCode,
  estimateShipping,
  getCartQuote,
  removeCartLine,
  removeDiscountCode,
  setCartNote,
  setCartQty,
  type CartResult,
} from "@/lib/cart/actions";
import type { Quote } from "@/lib/checkout/quote";

export type CartMessage = { tone: "error" | "success" | "info"; text: string } | null;

export const CART_CHANGED_EVENT = "cart:changed";
export const CART_OPEN_EVENT = "cart:open";

/** Opens the slide-over mini-cart from anywhere (e.g. after Add to cart). */
export function openCartDrawer() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(CART_OPEN_EVENT));
}

function optimisticQty(q: Quote, variantId: string, qty: number): Quote {
  const lines = q.lines
    .map((l) => (l.variantId === variantId ? { ...l, qty, linePaise: l.unitPaise * qty, netPaise: l.unitPaise * qty, lineDiscountPaise: 0 } : l))
    .filter((l) => l.qty > 0 || l.requestedQty > 0);
  const live = lines.filter((l) => l.qty > 0);
  const subtotal = live.reduce((s, l) => s + l.linePaise, 0);
  return {
    ...q,
    lines: qty === 0 ? lines.filter((l) => l.variantId !== variantId) : lines,
    itemCount: live.reduce((s, l) => s + l.qty, 0),
    totals: { ...q.totals, subtotalPaise: subtotal, goodsNetPaise: subtotal, discountPaise: 0, lineDiscountPaise: 0, orderDiscountPaise: 0 },
  };
}

/**
 * Client controller shared by the cart page and the mini-cart: optimistic quantity changes, then the SERVER quote
 * (discounts, shipping, tax recomputed from the DB) replaces the optimistic guess. Server Actions run one at a time,
 * so the last response always wins.
 */
export function useCart(initial: Quote) {
  const [quote, setQuote] = useState<Quote>(initial);
  const [message, setMessage] = useState<CartMessage>(null);
  const [busy, setBusy] = useState(0);
  const seq = useRef(0);

  const run = useCallback(async (call: () => Promise<CartResult>, optimistic?: (q: Quote) => Quote, okTone: "success" | "info" = "info") => {
    const id = ++seq.current;
    if (optimistic) setQuote(optimistic);
    setBusy((b) => b + 1);
    try {
      const r = await call();
      if (id === seq.current) {
        setQuote(r.quote);
        setMessage(r.message ? { tone: r.ok ? okTone : "error", text: r.message } : null);
      }
      window.dispatchEvent(new CustomEvent(CART_CHANGED_EVENT, { detail: { itemCount: r.quote.itemCount } }));
      return r;
    } catch {
      setMessage({ tone: "error", text: "Something went wrong. Please try again." });
      try {
        setQuote((await getCartQuote()).quote);
      } catch {
        /* offline: keep the optimistic state visible */
      }
      return null;
    } finally {
      setBusy((b) => b - 1);
    }
  }, []);

  return {
    quote,
    message,
    busy: busy > 0,
    setMessage,
    refresh: () => run(getCartQuote),
    setQty: (variantId: string, qty: number) => run(() => setCartQty(variantId, qty), (q) => optimisticQty(q, variantId, qty)),
    remove: (variantId: string) => run(() => removeCartLine(variantId), (q) => optimisticQty(q, variantId, 0)),
    applyCode: (code: string) => run(() => applyDiscountCode(code), undefined, "success"),
    removeCode: (code: string) => run(() => removeDiscountCode(code)),
    setNote: (note: string) => run(() => setCartNote(note)),
    estimate: (country: string, state: string, pin: string) => run(() => estimateShipping({ country, state, pin })),
    addUpsell: (variantId: string) => run(() => addToCartQuoted(variantId, 1), undefined, "success"),
  };
}

export type CartController = ReturnType<typeof useCart>;
