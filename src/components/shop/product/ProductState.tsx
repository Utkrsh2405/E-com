"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { findVariant, initialSelection, type PVariant } from "@/lib/shop/variant-select";

export type PriceDTO = { pricePaise: number; comparePaise: number | null; currency: string };

export type ClientVariant = PVariant & {
  sku: string;
  title: string | null;
  imageMediaId: string | null;
  price: PriceDTO;
};

export type ClientProduct = {
  id: string;
  title: string;
  slug: string;
  track: boolean;
  requiresShipping: boolean;
  options: { name: string; values: string[] }[];
  variants: ClientVariant[];
  images: { id: string; url: string; alt: string | null; width: number | null; height: number | null }[];
  taxIncluded: boolean;
  signedIn: boolean;
  wishlisted: boolean;
  initialVariantId: string | null;
};

type Ctx = {
  product: ClientProduct;
  selection: (string | null)[];
  setOption: (index: number, value: string) => void;
  variant: ClientVariant | null;
  qty: number;
  setQty: (n: number) => void;
};

const ProductCtx = createContext<Ctx | null>(null);

export function useProductState(): Ctx {
  const c = useContext(ProductCtx);
  if (!c) throw new Error("useProductState must be used inside <ProductStateProvider>");
  return c;
}

/** Holds variant selection shared by the gallery, price, option selectors and add-to-cart bars. Syncs ?variant=. */
export function ProductStateProvider({ product, children }: { product: ClientProduct; children: ReactNode }) {
  const start = useMemo(() => initialSelection(product.variants, product.track, product.initialVariantId), [product]);
  const [selection, setSelection] = useState<(string | null)[]>(() => product.options.map((_, i) => start?.opts[i] ?? null));
  const [qty, setQtyState] = useState(1);

  const variant = useMemo(() => (product.variants.length === 1 ? product.variants[0] : findVariant(product.variants, selection)), [product.variants, selection]);

  const setOption = useCallback(
    (index: number, value: string) => {
      setSelection((cur) => {
        const next = cur.map((v, i) => (i === index ? value : v));
        // If the combination does not exist/purchasable, snap the other options to the closest real variant.
        if (!findVariant(product.variants, next)) {
          const alt = product.variants.find((v) => (v.opts[index] ?? "").toLowerCase() === value.toLowerCase());
          if (alt) return product.options.map((_, i) => alt.opts[i] ?? null);
        }
        return next;
      });
      setQtyState(1);
    },
    [product],
  );

  useEffect(() => {
    if (!variant) return;
    try {
      const u = new URL(window.location.href);
      if (product.variants.length > 1) u.searchParams.set("variant", variant.id);
      else u.searchParams.delete("variant");
      if (u.href !== window.location.href) window.history.replaceState(window.history.state, "", u);
    } catch {
      /* ignore */
    }
  }, [variant, product.variants.length]);

  const setQty = useCallback((n: number) => setQtyState(Math.max(1, Math.min(99, Math.trunc(n) || 1))), []);

  const value = useMemo(() => ({ product, selection, setOption, variant, qty, setQty }), [product, selection, setOption, variant, qty, setQty]);
  return <ProductCtx.Provider value={value}>{children}</ProductCtx.Provider>;
}
