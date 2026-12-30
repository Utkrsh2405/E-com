import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { checkoutText as t } from "@/lib/checkout/locale";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { readCartLines } from "@/lib/cart/cart";
import { readCartMeta } from "@/lib/cart/meta";
import { quoteCheckout } from "@/lib/checkout/actions";
import { EventOnMount } from "@/components/tracking/EventOnMount";
import { CheckoutForm, type SavedAddress, type Prefill } from "./checkout-form";

export const metadata: Metadata = { title: t("title"), robots: { index: false } };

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
    <div className="rounded-2xl border border-dashed border-border-strong px-6 py-20 text-center">
      <p className="text-lg font-medium">{t("emptyCart")}</p>
      <Link href="/products" className="mt-6 inline-block rounded-lg bg-accent px-5 py-3 text-sm font-medium text-accent-foreground transition-colors hover:bg-accent-hover">
        {t("continueShopping")}
      </Link>
    </div>
  );
  if (lines.length === 0) return empty;

  const meta = await readCartMeta();
  const [initial, customer] = await Promise.all([quoteCheckout({ country: meta.country ?? undefined, state: meta.state, postalCode: meta.pin }), loadCustomer()]);
  if ("error" in initial && !("quote" in initial)) return <p className="text-danger">{initial.error}</p>;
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
    <div className="mx-auto max-w-6xl px-4 pb-28 pt-10 sm:px-6 md:pb-10">
      <h1 className="mb-8 text-3xl font-semibold sm:text-4xl">{t("title")}</h1>
      <Suspense fallback={<p className="text-muted">{t("loading")}</p>}>
        <CheckoutContent />
      </Suspense>
    </div>
  );
}
