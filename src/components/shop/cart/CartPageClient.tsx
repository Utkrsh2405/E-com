"use client";

import Link from "next/link";
import type { Quote } from "@/lib/checkout/quote";
import { CartLines } from "./CartLines";
import { DiscountBox, FreeShippingBar, NoteBox, ShippingEstimator, Upsell } from "./CartExtras";
import { CheckoutLink, Totals } from "./CartSummary";
import { useCart } from "./use-cart";

export function CartPageClient({ initial }: { initial: Quote }) {
  const c = useCart(initial);
  const q = c.quote;

  if (q.lines.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border-strong px-6 py-20 text-center">
        <p className="text-xl font-semibold">Your cart is empty</p>
        <p className="mt-1 text-muted">Looks like you haven&apos;t added anything yet.</p>
        <Link href="/products" className="mt-6 inline-block rounded-lg bg-accent px-5 py-3 text-sm font-medium text-accent-foreground transition-colors hover:bg-accent-hover">
          Continue shopping
        </Link>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-10 lg:grid-cols-[1fr_380px]">
      <div>
        <FreeShippingBar quote={q} />
        <CartLines quote={q} c={c} />
        <div className="mt-4">
          <NoteBox quote={q} c={c} />
        </div>
        <div className="mt-8">
          <Upsell quote={q} c={c} />
        </div>
      </div>
      <aside className="h-fit space-y-5 rounded-2xl border border-border bg-surface p-6 text-text shadow-card lg:sticky lg:top-24">
        <h2 className="text-lg font-semibold">Order summary</h2>
        <DiscountBox quote={q} c={c} />
        {c.message && (
          <p role={c.message.tone === "error" ? "alert" : "status"} className={`text-sm ${c.message.tone === "error" ? "text-danger" : c.message.tone === "success" ? "text-success" : "text-muted"}`}>
            {c.message.text}
          </p>
        )}
        <ShippingEstimator quote={q} c={c} />
        <Totals quote={q} />
        <CheckoutLink quote={q} busy={c.busy} />
        <p className="text-xs text-muted">Shipping, taxes and gift cards are finalized at checkout.</p>
      </aside>
    </div>
  );
}
