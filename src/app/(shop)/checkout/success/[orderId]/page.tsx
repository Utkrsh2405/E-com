import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { db } from "@/lib/db";
import { ORDER_COOKIE_NAME, verifyOrderCookie } from "@/lib/checkout/token";
import { formatMoney } from "@/lib/checkout/money";
import { EventOnMount } from "@/components/tracking/EventOnMount";

export const metadata: Metadata = { title: "Order confirmed", robots: { index: false } };

type Props = {
  params: Promise<{ orderId: string }>;
  searchParams: Promise<{ t?: string }>;
};

async function Confirmation({ params, searchParams }: Props) {
  const { orderId } = await params;
  const { t } = await searchParams;
  // A token in the URL (old links / direct hits): hand it to the confirm handler, which swaps it for a cookie.
  if (t) redirect(`/checkout/confirm/${encodeURIComponent(orderId)}?t=${encodeURIComponent(t)}`);
  const cookie = (await cookies()).get(ORDER_COOKIE_NAME)?.value;
  if (!verifyOrderCookie(orderId, cookie)) notFound();
  const order = await db.order.findUnique({
    where: { id: orderId },
    select: {
      number: true,
      status: true,
      paymentMethod: true,
      totalPaise: true,
      currency: true,
      items: { select: { id: true, title: true, sku: true, quantity: true, pricePaise: true } },
    },
  });
  if (!order) notFound();

  const message =
    order.status === "PAID"
      ? "Payment received. Thank you!"
      : order.status === "CANCELLED"
        ? "This order was cancelled."
        : order.paymentMethod === "cod"
          ? "Your order is placed. Pay on delivery."
          : "We are confirming your payment. Refresh this page in a moment.";

  const confirmed = order.status === "PAID" || order.status === "FULFILLED" || (order.status === "PENDING" && order.paymentMethod === "cod");
  return (
    <div className="space-y-4">
      {confirmed && (
        <EventOnMount
          name="Purchase"
          onceKey={orderId}
          data={{
            orderId, // event_id becomes purchase_<orderId>, matching the server-side event
            value: order.totalPaise / 100,
            currency: order.currency,
            contentIds: order.items.map((i) => i.sku),
            contents: order.items.map((i) => ({ id: i.sku, quantity: i.quantity, price: i.pricePaise / 100, name: i.title })),
            numItems: order.items.reduce((n, i) => n + i.quantity, 0),
          }}
        />
      )}
      <h1 className="text-3xl font-semibold">Order #{order.number}</h1>
      <p>{message}</p>
      <ul className="divide-y divide-neutral-200">
        {order.items.map((i) => (
          <li key={i.id} className="flex justify-between py-2 text-sm">
            <span>{i.title} x {i.quantity}</span>
            <span>{formatMoney(i.pricePaise * i.quantity, order.currency)}</span>
          </li>
        ))}
      </ul>
      <p className="font-semibold">Total: {formatMoney(order.totalPaise, order.currency)}</p>
      <Link href="/products" className="underline">Continue shopping</Link>
    </div>
  );
}

export default function SuccessPage(props: Props) {
  return (
    <div className="mx-auto max-w-3xl p-6">
      <Suspense fallback={<p>Loading order...</p>}>
        <Confirmation {...props} />
      </Suspense>
    </div>
  );
}
