import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { readCartLines } from "@/lib/cart/cart";
import { readCartMeta } from "@/lib/cart/meta";
import { quoteCheckout } from "@/lib/checkout/actions";
import { EventOnMount } from "@/components/tracking/EventOnMount";
import { CheckoutForm, type SavedAddress, type Prefill } from "./checkout-form";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

async function loadCustomer(): Promise<{ prefill: Prefill; addresses: SavedAddress[] }> {
  const empty = { prefill: { email: "", name: "", phone: "" }, addresses: [] as SavedAddress[] };
  try {
    const session = await auth();
    const u = session?.user as { id?: string; email?: string | null } | undefined;
    if (!u?.id && !u?.email) return empty;
    const customer = await db.customer.findFirst({
      where: { OR: [...(u.id ? [{ userId: u.id }] : []), ...(u.email ? [{ email: u.email.toLowerCase() }] : [])] },
      select: {
        email: true,
        name: true,
        phone: true,
        addresses: { take: 8, select: { id: true, line1: true, line2: true, city: true, state: true, postalCode: true, country: true, phone: true } },
      },
    });
    if (!customer) return { ...empty, prefill: { email: u.email ?? "", name: "", phone: "" } };
    return {
      prefill: { email: customer.email, name: customer.name ?? "", phone: customer.phone ?? "" },
      addresses: customer.addresses,
    };
  } catch {
    return empty;
  }
}

async function CheckoutContent() {
  const lines = await readCartLines();
  const empty = (
    <div className="rounded-lg border border-dashed border-neutral-300 p-10 text-center">
      <p className="text-lg font-medium">Your cart is empty</p>
      <Link href="/products" className="mt-3 inline-block underline">
        Continue shopping
      </Link>
    </div>
  );
  if (lines.length === 0) return empty;

  const meta = await readCartMeta();
  const [initial, customer] = await Promise.all([quoteCheckout({ country: meta.country ?? undefined, state: meta.state, postalCode: meta.pin }), loadCustomer()]);
  if ("error" in initial && !("quote" in initial)) return <p className="text-red-600">{initial.error}</p>;
  if (!("quote" in initial) || initial.quote.lines.length === 0) return empty;
  const q = initial.quote;
  return (
    <>
      <EventOnMount
        name="InitiateCheckout"
        data={{
          value: q.totals.goodsNetPaise / 100,
          currency: q.currency,
          contentIds: q.lines.map((l) => l.sku),
          contents: q.lines.map((l) => ({ id: l.sku, quantity: l.qty, price: l.unitPaise / 100, name: l.title })),
          numItems: q.itemCount,
        }}
        onceKey="checkout"
      />
      <CheckoutForm initial={initial} prefill={customer.prefill} addresses={customer.addresses} />
    </>
  );
}

export default function CheckoutPage() {
  return (
    <div className="mx-auto max-w-6xl p-4 pb-28 sm:p-6 md:pb-6">
      <h1 className="mb-6 text-3xl font-semibold">Checkout</h1>
      <Suspense fallback={<p className="text-neutral-600">Loading checkout...</p>}>
        <CheckoutContent />
      </Suspense>
    </div>
  );
}
