"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/db";
import { clientIp, limitBy } from "@/lib/rate-limit";
import { getSessionCustomer } from "./customer";

const idSchema = z.string().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/);
const MAX_WISHLIST = 200;

export type WishlistResult = { ok: boolean; signedIn: boolean; wishlisted?: boolean; ids?: string[]; message?: string };

async function throttle(scope: string, limit: number): Promise<boolean> {
  return limitBy(scope, clientIp(await headers()), limit, 60);
}

/** Signed-in customers only (guests use localStorage on the client). Toggles one product. */
export async function toggleWishlist(productId: string): Promise<WishlistResult> {
  const id = idSchema.safeParse(productId);
  if (!id.success) return { ok: false, signedIn: false, message: "Invalid product." };
  if (!(await throttle("wishlist:toggle", 60))) return { ok: false, signedIn: true, message: "Too many requests." };
  const sc = await getSessionCustomer(true);
  if (!sc) return { ok: false, signedIn: false };
  const where = { customerId_productId: { customerId: sc.customerId, productId: id.data } };
  const existing = await db.wishlistItem.findUnique({ where });
  if (existing) {
    await db.wishlistItem.delete({ where });
    return { ok: true, signedIn: true, wishlisted: false };
  }
  const product = await db.product.findFirst({ where: { id: id.data, status: "ACTIVE" }, select: { id: true } });
  if (!product) return { ok: false, signedIn: true, message: "This product is unavailable." };
  if ((await db.wishlistItem.count({ where: { customerId: sc.customerId } })) >= MAX_WISHLIST) {
    return { ok: false, signedIn: true, message: "Your wishlist is full." };
  }
  await db.wishlistItem.create({ data: { customerId: sc.customerId, productId: id.data } });
  return { ok: true, signedIn: true, wishlisted: true };
}

/** Merge guest (localStorage) ids into the signed-in wishlist and return the full set of ids. */
export async function syncWishlist(guestIds: string[]): Promise<WishlistResult> {
  if (!(await throttle("wishlist:sync", 20))) return { ok: false, signedIn: true, message: "Too many requests." };
  const sc = await getSessionCustomer(true);
  if (!sc) return { ok: false, signedIn: false };
  const ids = z.array(idSchema).max(MAX_WISHLIST).safeParse(guestIds.slice(0, MAX_WISHLIST));
  if (ids.success && ids.data.length) {
    const valid = await db.product.findMany({ where: { id: { in: ids.data }, status: "ACTIVE" }, select: { id: true } });
    if (valid.length) {
      await db.wishlistItem.createMany({ data: valid.map((p) => ({ customerId: sc.customerId, productId: p.id })), skipDuplicates: true });
    }
  }
  const all = await db.wishlistItem.findMany({ where: { customerId: sc.customerId }, orderBy: { createdAt: "desc" }, take: MAX_WISHLIST, select: { productId: true } });
  return { ok: true, signedIn: true, ids: all.map((a) => a.productId) };
}

/** Ids on the signed-in customer's wishlist (empty for guests). Runtime data: call under Suspense. */
export async function getWishlistIds(): Promise<string[]> {
  const sc = await getSessionCustomer();
  if (!sc) return [];
  try {
    const rows = await db.wishlistItem.findMany({ where: { customerId: sc.customerId }, take: MAX_WISHLIST, select: { productId: true } });
    return rows.map((r) => r.productId);
  } catch {
    return [];
  }
}
