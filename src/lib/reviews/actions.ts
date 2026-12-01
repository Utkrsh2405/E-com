"use server";

import { headers } from "next/headers";
import { revalidateTag } from "next/cache";
import { db } from "@/lib/db";
import { clientIp, limitBy } from "@/lib/rate-limit";
import { getSessionCustomer } from "@/lib/shop/customer";
import { reviewsTag } from "./data";
import { reviewInputSchema } from "./validate";

export type ReviewFormState = { ok: boolean; message: string; fieldErrors?: Record<string, string> };

/** Public: submit a review (stored PENDING). Rate-limited per IP and per product+identity; honeypot; plain text only. */
export async function submitReview(_prev: ReviewFormState, formData: FormData): Promise<ReviewFormState> {
  const parsed = reviewInputSchema.safeParse({
    productId: formData.get("productId"),
    rating: formData.get("rating"),
    title: formData.get("title") ?? "",
    body: formData.get("body"),
    name: formData.get("name"),
    website: formData.get("website") ?? "",
  });
  if (!parsed.success) {
    // Honeypot trip looks like success to bots.
    if (parsed.error.issues.some((i) => i.path[0] === "website")) return { ok: true, message: "Thanks! Your review is awaiting moderation." };
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0] ?? "form")] ??= i.message;
    return { ok: false, message: "Please fix the highlighted fields.", fieldErrors };
  }
  const v = parsed.data;
  const ip = clientIp(await headers());
  if (!(await limitBy("review:ip", ip, 5, 3600))) return { ok: false, message: "Too many reviews from your network. Try again later." };

  const product = await db.product.findFirst({ where: { id: v.productId, status: "ACTIVE" }, select: { id: true } });
  if (!product) return { ok: false, message: "This product is no longer available." };

  let customerId: string | null = null;
  let verified = false;
  const sc = await getSessionCustomer();
  if (sc) {
    customerId = sc.customerId;
    if (!(await limitBy("review:cust", `${sc.customerId}:${product.id}`, 2, 86_400))) return { ok: false, message: "You have already reviewed this product." };
    const existing = await db.productReview.findFirst({ where: { productId: product.id, customerId }, select: { id: true } });
    if (existing) return { ok: false, message: "You have already reviewed this product." };
    const bought = await db.orderItem.findFirst({
      where: { variant: { productId: product.id }, order: { customerId, status: { in: ["PAID", "FULFILLED"] } } },
      select: { id: true },
    });
    verified = !!bought;
  }

  await db.productReview.create({
    data: {
      productId: product.id,
      customerId,
      authorName: v.name,
      rating: v.rating,
      title: v.title || null,
      body: v.body,
      status: "PENDING",
      verifiedPurchase: verified,
    },
  });
  revalidateTag("reviews:admin", "max");
  revalidateTag(reviewsTag(product.id), "max");
  return { ok: true, message: "Thanks! Your review is awaiting moderation." };
}
