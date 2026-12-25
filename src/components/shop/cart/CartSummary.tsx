"use client";

import Link from "next/link";
import { formatMoney } from "@/lib/checkout/money";
import type { Quote } from "@/lib/checkout/quote";

export function Row({ label, value, strong, tone }: { label: React.ReactNode; value: React.ReactNode; strong?: boolean; tone?: "good" }) {
  return (
    <div className={`flex justify-between gap-4 ${strong ? "text-base font-semibold" : "text-sm"} ${tone === "good" ? "text-success" : ""}`}>
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}

/** Totals block shared by cart, drawer and checkout sidebar. `final` = a shipping rate/tax are real, not estimates. */
export function Totals({ quote, final = false }: { quote: Quote; final?: boolean }) {
  const t = quote.totals;
  const cur = quote.currency;
  return (
    <div className="space-y-2" aria-live="polite">
      <Row label={`Subtotal (${quote.itemCount} ${quote.itemCount === 1 ? "item" : "items"})`} value={formatMoney(t.subtotalPaise, cur)} />
      {t.discountPaise > 0 && <Row tone="good" label="Discounts" value={`-${formatMoney(t.discountPaise, cur)}`} />}
      {quote.shipping.required && (final || quote.shipping.selectedRateId) && (
        <Row
          label={final ? "Shipping" : "Shipping (estimate)"}
          value={t.shippingNetPaise === 0 ? "Free" : formatMoney(t.shippingNetPaise, cur)}
        />
      )}
      {t.shippingDiscountPaise > 0 && <Row tone="good" label="Shipping discount" value={`-${formatMoney(t.shippingDiscountPaise, cur)}`} />}
      {t.codFeePaise > 0 && <Row label="Cash on delivery fee" value={formatMoney(t.codFeePaise, cur)} />}
      {t.taxPaise > 0 && (
        <Row label={t.taxIncluded ? "Includes taxes" : "Taxes"} value={formatMoney(t.taxPaise, cur)} />
      )}
      {t.giftCardPaise > 0 && <Row tone="good" label="Gift card" value={`-${formatMoney(t.giftCardPaise, cur)}`} />}
      <div className="border-t border-border pt-3">
        <Row strong label="Total" value={`${formatMoney(t.totalPaise, cur)} ${cur}`} />
      </div>
    </div>
  );
}

export function CheckoutLink({ quote, busy, onNavigate }: { quote: Quote; busy: boolean; onNavigate?: () => void }) {
  const blocked = quote.itemCount === 0 || busy;
  return (
    <Link
      href="/checkout"
      onClick={onNavigate}
      aria-disabled={blocked}
      className={`block w-full rounded-lg bg-accent px-5 py-3.5 transition-colors text-center font-medium text-accent-foreground ${blocked ? "pointer-events-none opacity-50" : "hover:bg-accent-hover"}`}
    >
      {busy ? "Updating..." : "Checkout"}
    </Link>
  );
}
