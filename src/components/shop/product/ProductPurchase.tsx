"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { trackEvent } from "@/components/tracking/track";
import { addToCart, type CartActionState } from "@/lib/cart/actions";
import { isColorOption, swatchColor } from "@/lib/shop/swatch";
import { maxQty, optionValueState, stockBadge } from "@/lib/shop/variant-select";
import { formatMoney } from "@/lib/markets/pricing";
import { Price } from "../market/Price";
import { ShareButtons } from "./ShareButtons";
import { useProductState } from "./ProductState";
import { WishlistButton } from "./WishlistButton";

const initial: CartActionState = { ok: false, message: "" };
const BADGE = {
  in: "text-success",
  low: "text-warning",
  out: "text-danger",
  backorder: "text-info",
} as const;

export function ProductPurchase({ showShare = true }: { showShare?: boolean }) {
  const { product, variant, selection, setOption, qty, setQty } = useProductState();
  const [state, action, pending] = useActionState(addToCart, initial);
  const handled = useRef<CartActionState | null>(null);
  const cta = useRef<HTMLButtonElement>(null);
  const [ctaVisible, setCtaVisible] = useState(true);

  useEffect(() => {
    const el = cta.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setCtaVisible(e.isIntersecting), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!state.ok || handled.current === state || !variant) return;
    handled.current = state;
    const unit = variant.price.pricePaise / 100;
    trackEvent("AddToCart", { value: unit * qty, contentIds: [variant.sku], contents: [{ id: variant.sku, quantity: qty, price: unit }], numItems: qty });
  }, [state, variant, qty]);

  if (!variant) {
    return (
      <div className="space-y-2">
        <p className="text-danger" role="alert">This combination is unavailable.</p>
      </div>
    );
  }

  const badge = stockBadge(variant, product.track);
  const soldOut = badge.kind === "out";
  const max = maxQty(variant, product.track);
  const label = soldOut ? "Sold out" : badge.kind === "backorder" ? "Pre-order / backorder" : pending ? "Adding…" : "Add to cart";

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <Price price={variant.price} size="lg" showDiscount taxIncluded={product.taxIncluded ? true : undefined} />
        <p className={`text-sm font-medium ${BADGE[badge.kind]}`} role="status" aria-live="polite">
          <span aria-hidden>● </span>
          {badge.text}
        </p>
        <p className="text-xs text-muted">SKU: {variant.sku}</p>
      </div>

      {product.options.map((opt, i) => (
        <fieldset key={opt.name} className="space-y-2">
          <legend className="text-sm font-medium">
            {opt.name}: <span className="font-normal text-muted">{selection[i] ?? "Select"}</span>
          </legend>
          <div className="flex flex-wrap gap-2" role="group">
            {opt.values.map((val) => {
              const st = optionValueState(product.variants, product.track, i, val, selection);
              const selected = (selection[i] ?? "").toLowerCase() === val.toLowerCase();
              const disabled = !selected && !st.purchasable;
              const color = isColorOption(opt.name) ? swatchColor(val) : null;
              const base = disabled ? "cursor-not-allowed opacity-40" : "cursor-pointer";
              return color ? (
                <button key={val} type="button" disabled={disabled} aria-pressed={selected} aria-label={`${opt.name} ${val}${disabled ? " (unavailable)" : ""}`} title={val} onClick={() => setOption(i, val)}
                  className={`relative h-9 w-9 rounded-full border-2 ${base} ${selected ? "border-text ring-2 ring-ring ring-offset-2 ring-offset-surface" : "border-border-strong"}`} style={{ backgroundColor: color }}>
                  {disabled && <span aria-hidden className="absolute inset-0 flex items-center justify-center text-lg text-muted">╱</span>}
                </button>
              ) : (
                <button key={val} type="button" disabled={disabled} aria-pressed={selected} onClick={() => setOption(i, val)}
                  className={`min-w-11 rounded-md border px-3 py-2 text-sm ${base} ${selected ? "border-text bg-text text-surface" : "border-border-strong hover:border-text"} ${disabled ? "line-through" : ""}`}>
                  {val}
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}

      <form id="add-to-cart-form" action={action} className="space-y-3">
        <input type="hidden" name="variantId" value={variant.id} />
        <input type="hidden" name="qty" value={qty} />
        <div className="flex gap-3">
          <div className="inline-flex h-12 items-center rounded-md border border-border-strong" role="group" aria-label="Quantity">
            <button type="button" aria-label="Decrease quantity" disabled={qty <= 1} onClick={() => setQty(qty - 1)} className="h-full w-10 text-lg disabled:opacity-40">−</button>
            <input type="number" aria-label="Quantity" value={qty} min={1} max={max} onChange={(e) => setQty(Math.min(max, Number(e.target.value)))} className="h-full w-12 bg-transparent text-center [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none" />
            <button type="button" aria-label="Increase quantity" disabled={qty >= max} onClick={() => setQty(Math.min(max, qty + 1))} className="h-full w-10 text-lg disabled:opacity-40">+</button>
          </div>
          <button ref={cta} type="submit" disabled={pending || soldOut} className="h-12 flex-1 rounded-md bg-accent px-4 font-medium text-accent-foreground transition hover:bg-accent-hover disabled:opacity-50">
            {label}
          </button>
          <WishlistButton productId={product.id} signedIn={product.signedIn} initial={product.wishlisted} className="!h-12 !w-12 !rounded-md" />
        </div>
        {state.message && (
          <p role="status" className={state.ok ? "text-sm text-success" : "text-sm text-danger"}>
            {state.message}
          </p>
        )}
      </form>

      {showShare && <ShareButtons title={product.title} />}

      {/* Sticky mobile add-to-cart bar (shown when the main button scrolls out of view) */}
      <div aria-hidden={ctaVisible} className={`fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 p-3 shadow-[0_-4px_16px_rgba(0,0,0,0.08)] backdrop-blur transition-transform md:hidden ${ctaVisible ? "translate-y-full" : "translate-y-0"}`}>
        <div className="mx-auto flex max-w-xl items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{product.title}</p>
            <p className="text-sm text-muted">{formatMoney(variant.price.pricePaise, variant.price.currency)}</p>
          </div>
          <button type="submit" form="add-to-cart-form" tabIndex={ctaVisible ? -1 : 0} disabled={pending || soldOut} className="h-11 rounded-md bg-accent px-5 text-sm font-medium text-accent-foreground disabled:opacity-50">
            {soldOut ? "Sold out" : "Add to cart"}
          </button>
        </div>
      </div>
    </div>
  );
}
