import type { Metadata } from "next";
import { Suspense } from "react";
import { buildCartQuote } from "@/lib/cart/quote";
import { CartPageClient } from "@/components/shop/cart/CartPageClient";

export const metadata: Metadata = { title: "Cart", robots: { index: false } };

// Runtime data (cookies) lives under Suspense: the shell prerenders, the cart streams in.
async function CartContent() {
  const initial = await buildCartQuote();
  return <CartPageClient initial={initial} />;
}

export default function CartPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="mb-8 text-3xl font-semibold sm:text-4xl">Your cart</h1>
      <Suspense fallback={<p className="text-muted">Loading cart...</p>}>
        <CartContent />
      </Suspense>
    </div>
  );
}
