"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { CART_COOKIE } from "@/lib/cart/cookie";
import { readCartLines } from "@/lib/cart/cart";
import { clearCartMeta, readCartMeta } from "@/lib/cart/meta";
import { listPaymentMethods } from "@/lib/payments/registry";
import { cancelAndRestock } from "@/lib/orders/service";
import { loadPaymentAdapter } from "@/lib/orders/registry-helpers";
import { checkoutSchema, normalizePhone, parseUtm, quoteSchema } from "./schema";
import { emitOrderCreated } from "@/lib/events/emitters";
import { onOrderConfirmed } from "@/lib/tracking/order-events";
import { ORDER_COOKIE_NAME, ORDER_COOKIE_TTL_SECONDS, signOrderCookie, successCleanPath, successPath } from "./token";
import { clientIp, limitBy } from "@/lib/rate-limit";
import { priceCheckout } from "./pricing";
import { isRealMarket, lookupPincode, redeemDiscountsTx, redeemGiftCardTx } from "./deps";
import { availableMethods, codCapInMarket } from "./payment-support";
import { orderFxRate } from "./totals";
import { toQuote, type Quote } from "./quote";
import { markRecovered, upsertAbandonedCheckout } from "./abandoned";
import { releaseOrderBenefits } from "./release";
import type { CheckoutState } from "./types";

class StockError extends Error {}
class DiscountError extends Error {}
class GiftCardError extends Error {}

async function baseUrl(): Promise<string> {
  const env = process.env.APP_URL ?? process.env.NEXT_PUBLIC_APP_URL;
  if (env) return env.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/**
 * Lets the buyer open the confirmation page for THIS order. Set inside the Server Action so it is already present when
 * Next renders the redirect target in the same request (going through /checkout/confirm?t= first would render the success
 * page before the browser has received that route's Set-Cookie, and the page would show a 404 right after a successful order).
 */
async function grantOrderAccess(orderId: string): Promise<void> {
  (await cookies()).set(ORDER_COOKIE_NAME, signOrderCookie(orderId), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: successCleanPath(orderId),
    maxAge: ORDER_COOKIE_TTL_SECONDS,
  });
}

const codBaseCapPaise = () => Number(process.env.COD_MAX_PAISE ?? 5_000_000); // default INR 50,000

// ───────────── live quote (called by the checkout page on every relevant change) ─────────────

export type CheckoutQuote = {
  quote: Quote;
  methods: { id: string; label: string }[];
  /** Method the server recommends when the requested one is unavailable in this market. */
  paymentMethod: string | null;
  /** Why a normally-enabled method is hidden (shown as inline guidance). */
  hiddenReasons: string[];
  error?: string;
};

export async function quoteCheckout(input: unknown): Promise<CheckoutQuote | { error: string }> {
  const parsed = quoteSchema.safeParse(input);
  if (!parsed.success) return { error: "Invalid request." };
  const q = parsed.data;
  const ip = clientIp(await headers());
  if (!(await limitBy("quote:ip", ip, 90, 60))) return { error: "Too many requests. Please slow down." };
  const lines = await readCartLines();
  if (lines.length === 0) return { error: "Your cart is empty." };
  const meta = await readCartMeta();
  const priced = await priceCheckout({
    lines,
    country: q.country,
    state: q.state,
    postalCode: q.postalCode,
    codes: meta.codes,
    giftCode: q.giftCode,
    shippingRateId: q.shippingRateId,
    paymentMethod: q.paymentMethod,
    email: q.email,
  });
  const enabled = (await listPaymentMethods()).map((m) => ({ id: String(m.id), label: m.label }));
  const cap = codCapInMarket(codBaseCapPaise(), priced.market.fxRate, priced.market.isPrimary);
  const sel = priced.shipping.selected;
  const methods = availableMethods(enabled, {
    currency: priced.currency,
    codAvailable: !!sel?.codAvailable,
    codWithinCap: priced.totals.preGiftCardPaise - priced.codFeePaise <= cap,
    shippingRequired: priced.shipping.required,
  });
  const hiddenReasons = enabled
    .filter((m) => !methods.some((x) => x.id === m.id))
    .map((m) =>
      m.id === "cod"
        ? "Cash on delivery is not available for this destination or order value."
        : `${m.label} is not available for ${priced.currency} payments.`,
    );
  const chosen = q.paymentMethod && methods.some((m) => m.id === q.paymentMethod) ? q.paymentMethod : (methods[0]?.id ?? null);
  return { quote: toQuote(priced, { codes: meta.codes, note: meta.note }), methods, paymentMethod: chosen, hiddenReasons };
}

// ───────────── abandoned-checkout capture (debounced by the client) ─────────────

export async function captureCheckoutEmail(email: string, marketingConsent: boolean, country?: string): Promise<void> {
  const e = String(email ?? "").trim().toLowerCase();
  if (e.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) return;
  const ip = clientIp(await headers());
  // Consent may only be asserted by the signed-in owner of this email; anonymous callers can never opt anyone in.
  const sessionEmail = (await auth().catch(() => null))?.user?.email?.toLowerCase();
  const consent = marketingConsent === true && sessionEmail === e;
  if (!(await limitBy("abandon:ip", ip, 30, 600)) || !(await limitBy("abandon:email", e, 10, 600))) return;
  const lines = await readCartLines();
  if (lines.length === 0) return;
  const priced = await priceCheckout({ lines, country: /^[A-Za-z]{2}$/.test(country ?? "") ? country : undefined });
  if (priced.itemCount === 0) return;
  await upsertAbandonedCheckout({
    email: e,
    lines,
    totalPaise: priced.totals.goodsNetPaise,
    currency: priced.currency,
    marketingConsent: consent,
    verifiedOwner: sessionEmail === e,
  });
}

// ───────────── place order ─────────────

export async function placeOrder(_prev: CheckoutState, formData: FormData): Promise<CheckoutState> {
  const parsed = checkoutSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
    return { error: "Please fix the highlighted fields.", fieldErrors };
  }
  const d = parsed.data;
  const phone = normalizePhone(d.phone, d.country) ?? d.phone;
  // Abuse guard: each order reserves stock and fans out webhooks/conversions, so cap per IP and per contact.
  const ip = clientIp(await headers());
  if (
    !(await limitBy("order:ip", ip, 10, 600)) ||
    !(await limitBy("order:contact", `${d.email}|${phone}`, 5, 600))
  ) {
    return { error: "Too many orders from this device. Please wait a few minutes and try again." };
  }
  const baseUtm = parseUtm(formData.get("utm"));
  // Persist the buyer's tracking-consent state at placement so webhook/admin paths can honor it later (fail closed).
  const reqH = await headers();
  const consented =
    (await cookies()).get("consent_marketing")?.value === "1" && reqH.get("dnt") !== "1" && reqH.get("sec-gpc") !== "1";
  const utm = { ...(baseUtm ?? {}), _mc: consented ? "1" : "0" };

  const requested = await readCartLines();
  if (requested.length === 0) return { error: "Your cart is empty." };
  const meta = await readCartMeta();

  // Everything below is recomputed from the DB; no client figure is read. The market comes from the SHIPPING COUNTRY.
  const priced = await priceCheckout({
    lines: requested,
    country: d.country,
    state: d.state,
    postalCode: d.postalCode,
    codes: meta.codes,
    giftCode: d.giftCode,
    shippingRateId: d.shippingRateId,
    paymentMethod: d.paymentMethod,
    email: d.email,
  });
  const byId = new Map(priced.lines.map((l) => [l.variantId, l]));
  for (const r of requested) {
    const l = byId.get(r.v);
    if (!l) return { error: "An item in your cart is no longer available. Please review your cart." };
    if (l.qty < r.q) return { error: `Only ${l.stock} of "${l.title}" left in stock. Please update your cart.` };
  }
  const lines = priced.lines.filter((l) => l.qty > 0);
  if (lines.length === 0) return { error: "Your cart is empty." };

  // Rejected codes must not silently change the price the shopper agreed to.
  const bad = priced.discounts.rejected[0];
  if (bad) return { error: `Discount code ${bad.code} can't be applied: ${bad.reason} Remove it and try again.` };
  if (d.giftCode && priced.giftCardError) return { error: priced.giftCardError };

  // Delivery: the chosen rate is re-validated against the live options for this destination.
  if (priced.shipping.required) {
    if (priced.shipping.options.length === 0) {
      return { error: "Sorry, we don't deliver to this address yet.", fieldErrors: { country: "We don't ship to this destination" } };
    }
    if (!priced.shipping.selectionValid || !priced.shipping.selected) {
      return { error: "Please choose a delivery method available for your address.", fieldErrors: { shippingRateId: "Choose a delivery method" } };
    }
  }
  const t = priced.totals;
  const free = t.totalPaise === 0;

  // Payment method: must be enabled AND supported for this market currency (skipped for fully-covered orders).
  const isCod = d.paymentMethod === "cod" && !free;
  if (!free) {
    const enabled = (await listPaymentMethods()).map((m) => ({ id: String(m.id), label: m.label }));
    const cap = codCapInMarket(codBaseCapPaise(), priced.market.fxRate, priced.market.isPrimary);
    const ok = availableMethods(enabled, {
      currency: priced.currency,
      codAvailable: !!priced.shipping.selected?.codAvailable,
      codWithinCap: t.preGiftCardPaise - priced.codFeePaise <= cap,
      shippingRequired: priced.shipping.required,
    });
    if (!ok.some((m) => m.id === d.paymentMethod)) {
      return {
        error:
          d.paymentMethod === "cod"
            ? "Cash on delivery is not available for this order. Please pay online."
            : "That payment method is not available for your country. Please choose another.",
      };
    }
  }
  const paymentMethod = free ? (priced.giftCard ? "gift_card" : "free") : d.paymentMethod;

  let order: { id: string; number: number };
  try {
    order = await db.$transaction(async (tx) => {
      // Lock stock rows in a stable order so concurrent multi-item checkouts cannot deadlock.
      for (const l of [...lines].sort((a, b) => (a.variantId < b.variantId ? -1 : a.variantId > b.variantId ? 1 : 0))) {
        if (!l.tracked) continue;
        const res = await tx.productVariant.updateMany({
          where: l.allowBackorder ? { id: l.variantId } : { id: l.variantId, stock: { gte: l.qty } },
          data: { stock: { decrement: l.qty } },
        });
        if (res.count !== 1) throw new StockError(`"${l.title}" just sold out or has too little stock left.`);
      }
      const trackedLines = lines.filter((l) => l.tracked);
      if (trackedLines.length) {
        await tx.inventoryLog.createMany({
          data: trackedLines.map((l) => ({ variantId: l.variantId, delta: -l.qty, reason: "order", note: "Checkout" })),
        });
      }
      const customer = await tx.customer.upsert({
        where: { email: d.email },
        // Consent is only recorded for NEW customers: an anonymous checkout must not change an existing profile.
        create: { email: d.email, name: d.name, phone, marketingConsent: d.marketingConsent },
        update: {},
      });
      const created = await tx.order.create({
        data: {
          customerId: customer.id,
          status: free ? "PAID" : "PENDING",
          subtotalPaise: t.subtotalPaise,
          // shipping includes the COD fee; discountPaise includes the free-shipping discount, so that
          // subtotal + shipping (+ tax when exclusive) - discount - giftCard === total always holds.
          shippingPaise: t.shippingPaise + t.codFeePaise,
          taxPaise: t.taxPaise,
          totalPaise: t.totalPaise,
          currency: priced.currency,
          marketId: isRealMarket(priced.market) ? priced.market.id : null,
          fxRate: orderFxRate(priced.market.fxRate, priced.market.isPrimary),
          discountPaise: t.discountPaise + t.shippingDiscountPaise,
          discountCodes: priced.discounts.applied.map((a) => a.code).filter((c): c is string => !!c),
          giftCardPaise: t.giftCardPaise,
          shippingRateName: priced.shipping.selected?.name ?? null,
          paymentMethod,
          customerNote: d.note ?? meta.note ?? null,
          source: "web",
          shippingAddress: {
            name: d.name,
            phone,
            line1: d.line1,
            line2: d.line2 ?? null,
            city: d.city,
            state: d.state,
            postalCode: d.postalCode,
            country: d.country,
          },
          timeline: [
            {
              at: new Date().toISOString(),
              by: "customer",
              type: "placed",
              text: `Order placed (${priced.currency}${priced.market.includesTax ? ", tax included" : ", tax added"}${t.codFeePaise ? `, COD fee ${t.codFeePaise}` : ""}).`,
            },
          ],
          utm,
          items: {
            create: lines.map((l) => ({
              variantId: l.variantId,
              title: l.variantTitle ? `${l.title} - ${l.variantTitle}` : l.title,
              sku: l.sku,
              quantity: l.qty,
              pricePaise: l.unitPaise,
            })),
          },
          ...(isCod || free
            ? {}
            : { payments: { create: { provider: d.paymentMethod, status: "INITIATED", amountPaise: t.totalPaise } } }),
        },
        select: { id: true, number: true },
      });
      // Atomic usage-limit enforcement: a code used up in the meantime throws and rolls back the stock decrement too.
      if (priced.discounts.applied.length) {
        await redeemDiscountsTx(tx, {
          orderId: created.id,
          customerEmail: d.email,
          applied: priced.discounts.applied.map((a) => ({ discountId: a.discountId, amountPaise: a.amountPaise })),
        });
      }
      if (priced.giftCard && t.giftCardPaise > 0) {
        const taken = await redeemGiftCardTx(tx, { code: priced.giftCard.code, maxPaise: t.giftCardPaise, orderId: created.id, currency: priced.currency });
        if (taken !== t.giftCardPaise) throw new GiftCardError("Your gift card balance changed. Please review your order.");
      }
      return created;
    });
  } catch (e) {
    if (e instanceof StockError) return { error: `${e.message} Please review your cart.` };
    if (e instanceof GiftCardError) return { error: e.message };
    if (e instanceof DiscountError || (e instanceof Error && e.name === "DiscountLimitError")) {
      return { error: "Sorry, that discount code was just fully redeemed or reached its limit. Remove it and try again; nothing was charged." };
    }
    console.error("placeOrder transaction failed", e instanceof Error ? e.message : "unknown");
    return { error: "We could not place your order. Please try again." };
  }

  const clearCart = async () => {
    (await cookies()).delete(CART_COOKIE);
    await clearCartMeta();
    revalidatePath("/cart");
  };
  markRecovered(d.email, order.id).catch(() => {});

  emitOrderCreated(order.id);
  if (isCod || free) {
    onOrderConfirmed(order.id, { fromBuyerRequest: true, allowPending: true });
    await clearCart();
    await grantOrderAccess(order.id);
    redirect(successCleanPath(order.id));
  }

  // Online payment: provider call happens outside the DB transaction; amount + currency are the MARKET ones.
  const returnUrl = `${await baseUrl()}${successPath(order.id)}`;
  let result;
  try {
    const adapter = await loadPaymentAdapter(d.paymentMethod);
    if (!adapter) throw new Error("adapter unavailable");
    result = await adapter.createPayment({
      orderId: order.id,
      orderNumber: order.number,
      amountPaise: t.totalPaise,
      currency: priced.currency,
      customer: { email: d.email, phone, name: d.name },
      returnUrl,
    });
  } catch (e) {
    console.error("createPayment failed", d.paymentMethod, e instanceof Error ? e.message : "unknown");
    await cancelAndRestock(order.id, { failPayments: true });
    await releaseOrderBenefits(order.id).catch(() => {});
    return { error: "The payment provider is unavailable right now. Your order was not placed; please try again." };
  }

  await db.paymentTransaction.updateMany({
    where: { orderId: order.id, provider: d.paymentMethod, status: "INITIATED" },
    data: { providerRef: result.providerRef },
  });
  // Online payments keep the cart until the buyer comes back paid: clearing it here would re-render /checkout with an
  // empty cart (unmounting the payment launcher) and lose the cart if the buyer closes the payment window. The
  // /checkout/confirm handler clears the cart when the buyer returns with a valid order token.

  if (result.action.type === "redirect") redirect(result.action.url);
  if (result.action.type === "sdk") {
    return {
      sdk: {
        provider: d.paymentMethod,
        orderId: order.id,
        params: result.action.params,
        successUrl: successPath(order.id),
        customer: { name: d.name, email: d.email, phone },
      },
    };
  }
  await clearCart();
  await grantOrderAccess(order.id);
  redirect(successCleanPath(order.id));
}

// ───────────── India pincode auto-fill ─────────────

export async function lookupPincodeInfo(pin: string): Promise<{ state: string; city: string | null } | null> {
  const p = String(pin ?? "").trim();
  if (!/^[1-9]\d{5}$/.test(p)) return null;
  if (!(await limitBy("pin:ip", clientIp(await headers()), 60, 60))) return null;
  const r = await lookupPincode(p);
  return r ? { state: r.state, city: r.city ?? null } : null;
}
