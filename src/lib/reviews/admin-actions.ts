"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit, ForbiddenError, requirePermission } from "@/lib/guard";
import { BULK_ACTIONS, MAX_BULK } from "./admin-params";
import { reviewsTag } from "./data";
import { cleanPlain, REVIEW_LIMITS } from "./validate";

export type ModerationState = { ok: boolean; message: string };

const idList = z.array(z.string().regex(/^[A-Za-z0-9_-]{1,64}$/)).min(1, "Select at least one review.").max(MAX_BULK, `Select at most ${MAX_BULK} reviews.`);

function bust(productIds: Iterable<string>) {
  revalidateTag("reviews", "max");
  for (const id of new Set(productIds)) revalidateTag(reviewsTag(id), "max");
  revalidatePath("/admin/reviews");
}

const fail = (e: unknown): ModerationState => ({ ok: false, message: e instanceof ForbiddenError ? "You do not have permission to moderate reviews." : "Something went wrong. Please try again." });

/** Bulk approve / reject / delete. Requires reviews:moderate. */
export async function moderateReviews(_prev: ModerationState, formData: FormData): Promise<ModerationState> {
  try {
    const user = await requirePermission("reviews:moderate");
    const action = z.enum(BULK_ACTIONS).safeParse(formData.get("action"));
    const ids = idList.safeParse(formData.getAll("ids").map(String));
    if (!action.success) return { ok: false, message: "Unknown action." };
    if (!ids.success) return { ok: false, message: ids.error.issues[0]?.message ?? "Invalid selection." };

    const rows = await db.productReview.findMany({ where: { id: { in: ids.data } }, select: { id: true, productId: true } });
    const found = rows.map((r) => r.id);
    if (!found.length) return { ok: false, message: "Those reviews no longer exist." };
    if (action.data === "delete") await db.productReview.deleteMany({ where: { id: { in: found } } });
    else await db.productReview.updateMany({ where: { id: { in: found } }, data: { status: action.data === "approve" ? "APPROVED" : "REJECTED" } });
    await audit(user.id, `review.${action.data}`, { type: "ProductReview", id: found[0] }, { count: found.length });
    bust(rows.map((r) => r.productId));
    const verb = { approve: "Approved", reject: "Rejected", delete: "Deleted" }[action.data];
    return { ok: true, message: `${verb} ${found.length} review${found.length === 1 ? "" : "s"}.` };
  } catch (e) {
    return fail(e);
  }
}

/** Set or clear the merchant reply (plain text, <= 1000 chars). */
export async function replyToReview(_prev: ModerationState, formData: FormData): Promise<ModerationState> {
  try {
    const user = await requirePermission("reviews:moderate");
    const id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/).safeParse(formData.get("id"));
    if (!id.success) return { ok: false, message: "Invalid review." };
    const raw = cleanPlain(String(formData.get("reply") ?? ""));
    if (raw.length > REVIEW_LIMITS.reply) return { ok: false, message: `Replies are limited to ${REVIEW_LIMITS.reply} characters.` };
    const review = await db.productReview.findUnique({ where: { id: id.data }, select: { productId: true } });
    if (!review) return { ok: false, message: "That review no longer exists." };
    await db.productReview.update({ where: { id: id.data }, data: { reply: raw || null } });
    await audit(user.id, raw ? "review.reply" : "review.reply_clear", { type: "ProductReview", id: id.data });
    bust([review.productId]);
    return { ok: true, message: raw ? "Reply saved." : "Reply removed." };
  } catch (e) {
    return fail(e);
  }
}
