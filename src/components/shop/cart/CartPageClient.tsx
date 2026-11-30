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
      <div className="rounded-lg border border-dashed border-neutral-300 p-10 text-center">
        <p className="text-lg font-medium">Your cart is empty</p>
        <p className="mt-1 text-neutral-600">Looks like you haven&apos;t added anything yet.</p>
        <Link href="/products" className="mt-4 inline-block rounded-md bg-black px-5 py-2.5 text-white">
          Continue shopping
        </Link>
      </div>
    );
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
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
      <aside className="h-fit space-y-4 rounded-lg border border-neutral-200 p-4 lg:sticky lg:top-6">
        <h2 className="font-semibold">Order summary</h2>
        <DiscountBox quote={q} c={c} />
        {c.message && (
          <p role={c.message.tone === "error" ? "alert" : "status"} className={`text-sm ${c.message.tone === "error" ? "text-red-600" : c.message.tone === "success" ? "text-green-700" : "text-neutral-600"}`}>
            {c.message.text}
          </p>
        )}
        <ShippingEstimator quote={q} c={c} />
        <Totals quote={q} />
        <CheckoutLink quote={q} busy={c.busy} />
        <p className="text-xs text-neutral-500">Shipping, taxes and gift cards are finalized at checkout.</p>
      </aside>
    </div>
  );
}
