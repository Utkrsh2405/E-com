"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { ProductImage } from "@/components/shop/ProductImage";
import { getUpsell, type UpsellItem } from "@/lib/cart/actions";
import { COUNTRY_OPTIONS } from "@/lib/checkout/geo";
import { formatMoney } from "@/lib/checkout/money";
import type { Quote } from "@/lib/checkout/quote";
import type { CartController } from "./use-cart";

export function FreeShippingBar({ quote }: { quote: Quote }) {
  const f = quote.shipping.free;
  if (!f || quote.itemCount === 0) return null;
  return (
    <div className="rounded-md bg-neutral-50 p-3 text-sm" role="status">
      <p>
        {f.reached ? (
          <strong>You&apos;ve unlocked free shipping!</strong>
        ) : (
          <>
            You&apos;re <strong>{formatMoney(f.remainingPaise, quote.currency)}</strong> away from free shipping.
          </>
        )}
      </p>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-neutral-200" aria-hidden>
        <div className="h-full rounded-full bg-green-600 transition-all duration-500" style={{ width: `${f.pct}%` }} />
      </div>
    </div>
  );
}

export function DiscountBox({ quote, c }: { quote: Quote; c: CartController }) {
  const [code, setCode] = useState("");
  const id = useId();
  return (
    <div>
      <form
        className="flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!code.trim()) return;
          const r = await c.applyCode(code);
          if (r?.ok) setCode("");
        }}
      >
        <label htmlFor={id} className="sr-only">
          Discount code
        </label>
        <input
          id={id}
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="Discount code"
          autoComplete="off"
          maxLength={40}
          className="min-w-0 flex-1 rounded-md border border-neutral-300 px-3 py-2 text-sm uppercase placeholder:normal-case"
        />
        <button disabled={c.busy || !code.trim()} className="rounded-md border border-neutral-900 px-4 py-2 text-sm font-medium disabled:opacity-50">
          Apply
        </button>
      </form>
      {(quote.applied.length > 0 || quote.codes.length > 0) && (
        <ul className="mt-2 flex flex-wrap gap-2" aria-label="Applied discounts">
          {quote.codes.map((k) => {
            const a = quote.applied.find((x) => (x.code ?? "").toUpperCase() === k);
            return (
              <li key={k} className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2.5 py-1 text-xs text-green-800">
                <span className="font-semibold">{k}</span>
                {a && <span>-{formatMoney(a.amountPaise, quote.currency)}</span>}
                <button type="button" aria-label={`Remove code ${k}`} onClick={() => c.removeCode(k)} className="ml-1 text-green-900 hover:text-red-700">
                  &times;
                </button>
              </li>
            );
          })}
          {quote.applied
            .filter((a) => !a.code)
            .map((a) => (
              <li key={a.title} className="rounded-full bg-blue-50 px-2.5 py-1 text-xs text-blue-800">
                {a.title} -{formatMoney(a.amountPaise, quote.currency)}
              </li>
            ))}
        </ul>
      )}
    </div>
  );
}

export function NoteBox({ quote, c }: { quote: Quote; c: CartController }) {
  const [open, setOpen] = useState(!!quote.note);
  const [note, setNote] = useState(quote.note);
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-sm underline">
        Add a note to your order
      </button>
    );
  }
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium">Order note</span>
      <textarea
        value={note}
        maxLength={500}
        rows={2}
        onChange={(e) => setNote(e.target.value)}
        onBlur={() => note !== quote.note && c.setNote(note)}
        className="w-full rounded-md border border-neutral-300 px-3 py-2"
        placeholder="Gift message, delivery instructions..."
      />
    </label>
  );
}

export function ShippingEstimator({ quote, c }: { quote: Quote; c: CartController }) {
  const [open, setOpen] = useState(false);
  const [country, setCountry] = useState(quote.country);
  const [pin, setPin] = useState("");
  if (!quote.shipping.required) return null;
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-sm underline">
        Estimate shipping
      </button>
    );
  }
  return (
    <div className="space-y-2 text-sm">
      <p className="font-medium">Estimate shipping</p>
      <form
        className="grid grid-cols-[1fr_auto] gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void c.estimate(country, "", pin);
        }}
      >
        <select aria-label="Country" value={country} onChange={(e) => setCountry(e.target.value)} className="col-span-2 rounded-md border border-neutral-300 px-3 py-2">
          {COUNTRY_OPTIONS.map((o) => (
            <option key={o.code} value={o.code}>
              {o.name}
            </option>
          ))}
        </select>
        <input
          aria-label="Postal code or pincode"
          value={pin}
          onChange={(e) => setPin(e.target.value.slice(0, 12))}
          placeholder={country === "IN" ? "Pincode" : "Postal code"}
          autoComplete="postal-code"
          className="rounded-md border border-neutral-300 px-3 py-2"
        />
        <button disabled={c.busy} className="rounded-md border border-neutral-900 px-4 py-2 font-medium disabled:opacity-50">
          Estimate
        </button>
      </form>
      {quote.shipping.options.length === 0 ? (
        <p className="text-neutral-600">We don&apos;t ship to this destination yet.</p>
      ) : (
        <ul className="space-y-1">
          {quote.shipping.options.map((o) => (
            <li key={o.rateId} className="flex justify-between gap-2">
              <span>
                {o.name}
                {o.etaText && <span className="text-neutral-500"> ({o.etaText})</span>}
              </span>
              <span className="tabular-nums">{o.pricePaise === 0 ? "Free" : formatMoney(o.pricePaise, quote.currency)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function Upsell({ quote, c }: { quote: Quote; c: CartController }) {
  const [items, setItems] = useState<UpsellItem[]>([]);
  const key = quote.lines.map((l) => l.variantId).join(",");
  useEffect(() => {
    let live = true;
    if (!key) return;
    getUpsell()
      .then((r) => live && setItems(r))
      .catch(() => live && setItems([]));
    return () => {
      live = false;
    };
  }, [key]);
  const shown = items.filter((i) => !quote.lines.some((l) => l.variantId === i.variantId));
  if (shown.length === 0) return null;
  return (
    <section aria-label="You might also like">
      <h3 className="mb-2 text-sm font-semibold">You might also like</h3>
      <ul className="space-y-3">
        {shown.map((i) => (
          <li key={i.variantId} className="flex items-center gap-3">
            <ProductImage sizes="96px" image={i.image ? { url: i.image, alt: i.title } : null} className="size-14 rounded-md" />
            <div className="min-w-0 flex-1 text-sm">
              <Link href={`/products/${i.slug}`} className="block truncate font-medium hover:underline">
                {i.title}
              </Link>
              <span className="text-neutral-600">{formatMoney(i.unitPaise, i.currency)}</span>
            </div>
            <button disabled={c.busy} onClick={() => c.addUpsell(i.variantId)} className="rounded-md border border-neutral-900 px-3 py-1.5 text-sm font-medium disabled:opacity-50">
              Add
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
