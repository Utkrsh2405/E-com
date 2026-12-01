"use server";

import { cookies, headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { clientIp, limitBy } from "@/lib/rate-limit";
import { CART_COOKIE, MAX_LINES, MAX_QTY, encodeCart, type CartLine } from "./cookie";
import { readCartLines } from "./cart";
import { MAX_CODES, normalizeCode, readCartMeta, writeCartMeta } from "./meta";
import { buildCartQuote } from "./quote";
import { priceCheckout } from "@/lib/checkout/pricing";
import { crossSell, requestMarket, variantPrices } from "@/lib/checkout/deps";
import type { Quote } from "@/lib/checkout/quote";

export type CartActionState = { ok: boolean; message: string };
/** Result of every interactive cart action: always the fresh server-priced quote, plus an optional message. */
export type CartResult = { quote: Quote; ok: boolean; message?: string };

const idSchema = z.string().min(1).max(64);
const qtySchema = z.coerce.number().int().min(0).max(MAX_QTY);

async function save(lines: CartLine[]) {
  const store = await cookies();
  if (lines.length === 0) {
    store.delete(CART_COOKIE);
  } else {
    store.set(CART_COOKIE, encodeCart(lines), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
  }
  revalidatePath("/cart");
}

/** Purchasable quantity for a variant: null = unavailable; Infinity-ish (MAX_QTY) when untracked / backorder. */
async function stockFor(variantId: string): Promise<number | null> {
  const v = await db.productVariant.findFirst({
    where: { id: variantId, product: { status: "ACTIVE" } },
    select: { stock: true, allowBackorder: true, product: { select: { trackInventory: true } } },
  });
  if (!v) return null;
  return !v.product.trackInventory || v.allowBackorder ? MAX_QTY : Math.max(0, v.stock);
}

async function throttle(scope: string, limit: number, windowSec: number): Promise<boolean> {
  return limitBy(scope, clientIp(await headers()), limit, windowSec);
}

const result = async (ok: boolean, message?: string): Promise<CartResult> => ({ quote: await buildCartQuote(), ok, message });

export async function addToCart(_prev: CartActionState, formData: FormData): Promise<CartActionState> {
  const parsed = z
    .object({ variantId: idSchema, qty: qtySchema.min(1) })
    .safeParse({ variantId: formData.get("variantId"), qty: formData.get("qty") ?? 1 });
  if (!parsed.success) return { ok: false, message: "Invalid request." };
  if (!(await throttle("cart:add", 120, 60))) return { ok: false, message: "Too many requests. Please slow down." };
  const { variantId, qty } = parsed.data;
  const stock = await stockFor(variantId);
  if (stock === null) return { ok: false, message: "This item is unavailable." };
  if (stock <= 0) return { ok: false, message: "Out of stock." };

  const lines = await readCartLines();
  const existing = lines.find((l) => l.v === variantId);
  if (!existing && lines.length >= MAX_LINES) return { ok: false, message: "Cart is full." };
  const wanted = (existing?.q ?? 0) + qty;
  const next = Math.min(stock, MAX_QTY, wanted);
  await save(
    existing ? lines.map((l) => (l.v === variantId ? { v: variantId, q: next } : l)) : [...lines, { v: variantId, q: next }],
  );
  return { ok: true, message: next < wanted ? `Added. Only ${next} available.` : "Added to cart." };
}

/** Same as addToCart but returns the fresh quote (used by the upsell slot / drawer). */
export async function addToCartQuoted(variantId: string, qty = 1): Promise<CartResult> {
  const fd = new FormData();
  fd.set("variantId", variantId);
  fd.set("qty", String(qty));
  const r = await addToCart({ ok: false, message: "" }, fd);
  return result(r.ok, r.message);
}

// No-JS fallbacks (plain <form action>) kept from v1.
export async function updateCartItem(formData: FormData): Promise<void> {
  const parsed = z
    .object({ variantId: idSchema, qty: qtySchema })
    .safeParse({ variantId: formData.get("variantId"), qty: formData.get("qty") });
  if (!parsed.success) return;
  await applyQty(parsed.data.variantId, parsed.data.qty);
}

export async function removeCartItem(formData: FormData): Promise<void> {
  const parsed = idSchema.safeParse(formData.get("variantId"));
  if (!parsed.success) return;
  await save((await readCartLines()).filter((l) => l.v !== parsed.data));
}

async function applyQty(variantId: string, qty: number): Promise<string | undefined> {
  const lines = await readCartLines();
  if (!lines.some((l) => l.v === variantId)) return;
  const without = lines.filter((l) => l.v !== variantId);
  if (qty === 0) return void (await save(without));
  const stock = await stockFor(variantId);
  const q = Math.min(qty, stock ?? 0);
  if (q <= 0) return void (await save(without));
  await save(lines.map((l) => (l.v === variantId ? { v: variantId, q } : l)));
  return q < qty ? `Only ${q} available.` : undefined;
}

export async function getCartQuote(): Promise<CartResult> {
  return result(true);
}

export async function setCartQty(variantId: string, qty: number): Promise<CartResult> {
  const p = z.object({ id: idSchema, qty: qtySchema }).safeParse({ id: variantId, qty });
  if (!p.success) return result(false, "Invalid request.");
  if (!(await throttle("cart:mut", 240, 60))) return result(false, "Too many requests. Please slow down.");
  const msg = await applyQty(p.data.id, p.data.qty);
  return result(!msg, msg);
}

export async function removeCartLine(variantId: string): Promise<CartResult> {
  const p = idSchema.safeParse(variantId);
  if (!p.success) return result(false, "Invalid request.");
  await save((await readCartLines()).filter((l) => l.v !== p.data));
  return result(true);
}

export async function setCartNote(note: string): Promise<CartResult> {
  const n = String(note ?? "").slice(0, 500);
  const meta = await readCartMeta();
  await writeCartMeta({ ...meta, note: n.trim() ? n : undefined });
  return result(true);
}

/** Adds a code only when the engine accepts it for this cart; otherwise returns the engine's reason. */
export async function applyDiscountCode(raw: string): Promise<CartResult> {
  // Brute-force guard: codes are guessable strings, so cap attempts per IP.
  if (!(await throttle("cart:code", 20, 600))) return result(false, "Too many attempts. Please wait a few minutes.");
  const code = normalizeCode(String(raw ?? ""));
  if (!code) return result(false, "Enter a valid discount code.");
  const meta = await readCartMeta();
  if (meta.codes.includes(code)) return result(true, "That code is already applied.");
  if (meta.codes.length >= MAX_CODES) return result(false, `You can apply up to ${MAX_CODES} codes.`);
  const lines = await readCartLines();
  if (lines.length === 0) return result(false, "Add something to your cart first.");
  const priced = await priceCheckout({
    lines,
    country: meta.country ?? null,
    state: meta.state ?? null,
    postalCode: meta.pin ?? null,
    codes: [...meta.codes, code],
  });
  const rejected = priced.discounts.rejected.find((r) => r.code.toUpperCase() === code);
  if (rejected) return result(false, rejected.reason || "That code can't be applied to this cart.");
  const accepted = priced.discounts.applied.some((a) => (a.code ?? "").toUpperCase() === code);
  if (!accepted) return result(false, "That code isn't valid.");
  await writeCartMeta({ ...meta, codes: [...meta.codes, code] });
  return result(true, "Discount applied.");
}

export async function removeDiscountCode(raw: string): Promise<CartResult> {
  const code = normalizeCode(String(raw ?? ""));
  const meta = await readCartMeta();
  if (code) await writeCartMeta({ ...meta, codes: meta.codes.filter((c) => c !== code) });
  return result(true);
}

const estimateSchema = z.object({
  country: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/),
  state: z.string().trim().max(100).optional(),
  pin: z.string().trim().max(12).optional(),
});

/** Stores the shipping-estimate inputs (country/state/pin) and returns the quote including live options. */
export async function estimateShipping(input: { country: string; state?: string; pin?: string }): Promise<CartResult> {
  const p = estimateSchema.safeParse(input);
  if (!p.success) return result(false, "Choose a country.");
  if (!(await throttle("cart:est", 60, 60))) return result(false, "Too many requests. Please slow down.");
  const meta = await readCartMeta();
  await writeCartMeta({ ...meta, country: p.data.country, state: p.data.state || undefined, pin: p.data.pin || undefined });
  return result(true);
}

export type UpsellItem = {
  variantId: string;
  title: string;
  variantTitle: string | null;
  slug: string;
  image: string | null;
  unitPaise: number;
  currency: string;
};

/** Upsell slot: marketing getCrossSell (if present) -> in-stock variants priced in the buyer's market. */
export async function getUpsell(): Promise<UpsellItem[]> {
  const lines = await readCartLines();
  if (lines.length === 0) return [];
  const ids = await crossSell(lines.map((l) => l.v));
  if (ids.length === 0) return [];
  const variants = await db.productVariant.findMany({
    where: { id: { in: ids }, product: { status: "ACTIVE" }, OR: [{ stock: { gt: 0 } }, { allowBackorder: true }] },
    select: {
      id: true,
      title: true,
      pricePaise: true,
      comparePaise: true,
      product: { select: { title: true, slug: true, media: { orderBy: { position: "asc" }, take: 1, select: { media: { select: { url: true } } } } } },
    },
  });
  const { market } = await requestMarket();
  const prices = await variantPrices(variants, market);
  return variants
    .filter((v) => prices.has(v.id))
    .slice(0, 3)
    .map((v) => ({
      variantId: v.id,
      title: v.product.title,
      variantTitle: v.title,
      slug: v.product.slug,
      image: v.product.media[0]?.media.url ?? null,
      unitPaise: prices.get(v.id)!.pricePaise,
      currency: prices.get(v.id)!.currency,
    }));
}
