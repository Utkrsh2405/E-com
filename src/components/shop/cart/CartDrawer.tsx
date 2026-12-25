"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { getCartQuote } from "@/lib/cart/actions";
import { EMPTY_TOTALS, type Quote } from "@/lib/checkout/quote";
import { CartLines } from "./CartLines";
import { DiscountBox, FreeShippingBar, NoteBox, Upsell } from "./CartExtras";
import { CheckoutLink, Totals } from "./CartSummary";
import { CART_CHANGED_EVENT, CART_OPEN_EVENT, openCartDrawer, useCart } from "./use-cart";

const EMPTY: Quote = {
  currency: "INR",
  country: "IN",
  marketName: "",
  lines: [],
  itemCount: 0,
  totals: EMPTY_TOTALS,
  applied: [],
  rejected: [],
  shipping: { required: false, options: [], selectedRateId: null, free: null },
  taxBreakdown: [],
  giftCard: null,
  giftCardError: null,
  codFeePaise: 0,
  codes: [],
  note: "",
};

/** Header cart icon with a live count. Place it in the site header; it opens the drawer. */
export function CartButton({ className = "" }: { className?: string }) {
  const [count, setCount] = useState(0);
  const load = useCallback(() => {
    fetch("/api/cart", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && typeof j.itemCount === "number" && setCount(j.itemCount))
      .catch(() => {});
  }, []);
  useEffect(() => {
    load();
    const on = (e: Event) => {
      const n = (e as CustomEvent<{ itemCount?: number }>).detail?.itemCount;
      if (typeof n === "number") setCount(n);
      else load();
    };
    window.addEventListener(CART_CHANGED_EVENT, on);
    return () => window.removeEventListener(CART_CHANGED_EVENT, on);
  }, [load]);
  return (
    <button type="button" onClick={openCartDrawer} aria-label={`Open cart, ${count} items`} className={`relative inline-flex items-center gap-1 ${className}`}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
        <path d="M6 7h12l-1 13H7L6 7Z" />
        <path d="M9 7a3 3 0 0 1 6 0" />
      </svg>
      {count > 0 && <span className="absolute -right-2 -top-2 grid min-w-5 place-items-center rounded-full bg-accent px-1 text-[11px] leading-5 text-accent-foreground">{count}</span>}
    </button>
  );
}

function DrawerBody({ initial, onClose }: { initial: Quote; onClose: () => void }) {
  const c = useCart(initial);
  const q = c.quote;
  return (
    <>
      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-2">
        {q.lines.length === 0 ? (
          <div className="py-16 text-center">
            <p className="font-medium">Your cart is empty</p>
            <Link href="/products" onClick={onClose} className="mt-3 inline-block underline">
              Continue shopping
            </Link>
          </div>
        ) : (
          <>
            <FreeShippingBar quote={q} />
            <CartLines quote={q} c={c} compact />
            <NoteBox quote={q} c={c} />
            <Upsell quote={q} c={c} />
          </>
        )}
      </div>
      {q.lines.length > 0 && (
        <div className="space-y-3 border-t border-border p-4">
          <DiscountBox quote={q} c={c} />
          {c.message && <p role={c.message.tone === "error" ? "alert" : "status"} className={`text-sm ${c.message.tone === "error" ? "text-danger" : "text-success"}`}>{c.message.text}</p>}
          <Totals quote={q} />
          <CheckoutLink quote={q} busy={c.busy} onNavigate={onClose} />
          <Link href="/cart" onClick={onClose} className="block text-center text-sm underline">
            View full cart
          </Link>
        </div>
      )}
    </>
  );
}

/** Slide-over mini cart. Mount once (e.g. in the shop layout); open with openCartDrawer() or <CartButton />. */
export function CartDrawer() {
  const [open, setOpen] = useState(false);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [gen, setGen] = useState(0);
  const panel = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(null);

  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    const onOpen = () => {
      opener.current = document.activeElement;
      setQuote(null);
      setGen((g) => g + 1); // fresh server quote and remounted controller every time it opens
      setOpen(true);
    };
    window.addEventListener(CART_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(CART_OPEN_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (!open) return;
    let live = true;
    getCartQuote()
      .then((r) => live && setQuote(r.quote))
      .catch(() => live && setQuote(EMPTY));
    return () => {
      live = false;
    };
  }, [open, gen]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return close();
      if (e.key !== "Tab" || !panel.current) return;
      const f = panel.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])');
      if (f.length === 0) return;
      const first = f[0];
      const last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
      (opener.current as HTMLElement | null)?.focus?.();
    };
  }, [open, close]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50" role="presentation">
      <button type="button" aria-label="Close cart" tabIndex={-1} className="absolute inset-0 bg-black/40" onClick={close} />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label="Shopping cart"
        tabIndex={-1}
        className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col bg-surface text-text shadow-float outline-none"
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="font-semibold">Your cart</h2>
          <button type="button" onClick={close} aria-label="Close" className="grid size-9 place-items-center rounded-lg hover:bg-surface-muted">
            &times;
          </button>
        </div>
        {quote ? <DrawerBody key={gen} initial={quote} onClose={close} /> : <p className="p-6 text-muted">Loading...</p>}
      </div>
    </div>
  );
}
