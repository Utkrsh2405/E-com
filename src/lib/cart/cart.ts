import { cookies } from "next/headers";
import { CART_COOKIE, decodeCart, type CartLine } from "./cookie";
import { priceCheckout, type CheckoutLine } from "@/lib/checkout/pricing";

/** Back-compat shape (older callers): amounts are in the market currency (see `currency`). */
export type PricedLine = Pick<
  CheckoutLine,
  "variantId" | "qty" | "stock" | "title" | "variantTitle" | "sku" | "slug" | "unitPaise" | "image" | "linePaise"
>;
export type PricedCart = { lines: PricedLine[]; subtotalPaise: number; itemCount: number; currency: string };

export async function readCartLines(): Promise<CartLine[]> {
  return decodeCart((await cookies()).get(CART_COOKIE)?.value);
}

/** Lightweight market-priced cart (no discounts/shipping/tax). Needs request context: call under Suspense. */
export async function getPricedCart(lines?: CartLine[]): Promise<PricedCart> {
  const raw = lines ?? (await readCartLines());
  if (raw.length === 0) return { lines: [], subtotalPaise: 0, itemCount: 0, currency: "INR" };
  const p = await priceCheckout({ lines: raw });
  return { lines: p.lines, subtotalPaise: p.totals.subtotalPaise, itemCount: p.itemCount, currency: p.currency };
}
