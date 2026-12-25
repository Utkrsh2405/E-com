"use client";

import Link from "next/link";
import { ProductImage } from "@/components/shop/ProductImage";
import { formatMoney } from "@/lib/checkout/money";
import type { Quote, QuoteLine } from "@/lib/checkout/quote";
import type { CartController } from "./use-cart";

function Stepper({ line, c, compact }: { line: QuoteLine; c: CartController; compact?: boolean }) {
  const max = Math.max(1, line.stock);
  const btn = "grid size-8 place-items-center text-lg leading-none text-neutral-700 hover:bg-neutral-100 disabled:opacity-40";
  return (
    <div className="inline-flex items-center rounded-md border border-neutral-300" role="group" aria-label={`Quantity for ${line.title}`}>
      <button type="button" className={btn} aria-label="Decrease quantity" onClick={() => c.setQty(line.variantId, line.qty - 1)}>
        &minus;
      </button>
      <input
        aria-label="Quantity"
        inputMode="numeric"
        className={`${compact ? "w-9" : "w-11"} border-x border-neutral-300 py-1 text-center text-sm tabular-nums`}
        value={line.qty}
        onChange={(e) => {
          const n = Math.max(0, Math.min(max, Math.floor(Number(e.target.value.replace(/\D/g, "")) || 0)));
          if (n !== line.qty) c.setQty(line.variantId, n);
        }}
      />
      <button
        type="button"
        className={btn}
        aria-label="Increase quantity"
        disabled={line.qty >= max}
        onClick={() => c.setQty(line.variantId, line.qty + 1)}
      >
        +
      </button>
    </div>
  );
}

export function CartLines({ quote, c, compact = false }: { quote: Quote; c: CartController; compact?: boolean }) {
  const cur = quote.currency;
  return (
    <ul className="divide-y divide-neutral-200" aria-label="Cart items">
      {quote.lines.map((l) => (
        <li key={l.variantId} className="flex gap-3 py-4">
          <Link href={`/products/${l.slug}`} className="shrink-0">
            <ProductImage sizes="96px" image={l.image ? { url: l.image, alt: l.title } : null} className={`${compact ? "size-16" : "size-24"} rounded-md`} />
          </Link>
          <div className="min-w-0 flex-1">
            <div className="flex justify-between gap-2">
              <div className="min-w-0">
                <Link href={`/products/${l.slug}`} className="block truncate font-medium hover:underline">
                  {l.title}
                </Link>
                {l.variantTitle && <p className="truncate text-sm text-neutral-600">{l.variantTitle}</p>}
                <p className="text-sm text-neutral-700">
                  {formatMoney(l.unitPaise, cur)}
                  {l.comparePaise && <s className="ml-2 text-neutral-400">{formatMoney(l.comparePaise, cur)}</s>}
                </p>
              </div>
              <div className="text-right">
                <p className="font-medium tabular-nums">{formatMoney(l.linePaise - l.lineDiscountPaise, cur)}</p>
                {l.lineDiscountPaise > 0 && <s className="text-xs text-neutral-400 tabular-nums">{formatMoney(l.linePaise, cur)}</s>}
              </div>
            </div>
            {l.qty === 0 ? (
              <p className="mt-1 text-sm text-red-600">Out of stock - not included in your total</p>
            ) : (
              <div className="mt-2 flex items-center gap-3">
                <Stepper line={l} c={c} compact={compact} />
                {l.requestedQty > l.qty && <span className="text-xs text-amber-700">Only {l.qty} available</span>}
                <button type="button" onClick={() => c.remove(l.variantId)} className="text-sm text-neutral-600 underline hover:text-red-600">
                  Remove
                </button>
              </div>
            )}
            {l.qty === 0 && (
              <button type="button" onClick={() => c.remove(l.variantId)} className="mt-1 text-sm underline">
                Remove
              </button>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
