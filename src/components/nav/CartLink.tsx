"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getCartQuote } from "@/lib/cart/actions";
import { BagIcon } from "./icons";

const CART_CHANGED = "cart:changed";

/** Cart icon with a live item-count badge (refreshes on the storefront's cart:changed event). */
export function CartLink({ staticCount }: { staticCount?: number }) {
  const [count, setCount] = useState<number>(staticCount ?? 0);

  useEffect(() => {
    if (staticCount !== undefined) return;
    let alive = true;
    const load = () =>
      getCartQuote()
        .then((r) => alive && setCount(r.quote.itemCount))
        .catch(() => undefined);
    load();
    window.addEventListener(CART_CHANGED, load);
    return () => {
      alive = false;
      window.removeEventListener(CART_CHANGED, load);
    };
  }, [staticCount]);

  return (
    <Link href="/cart" aria-label={count ? `Cart, ${count} items` : "Cart"} className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg transition-colors hover:bg-current/8">
      <BagIcon />
      {count > 0 ? (
        <span className="absolute right-0.5 top-0.5 inline-flex min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold leading-4 text-accent-foreground">
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </Link>
  );
}
