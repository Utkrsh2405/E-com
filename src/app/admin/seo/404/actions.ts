"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { audit, requirePermission } from "@/lib/guard";
import { saveRedirect } from "@/lib/seo/actions";
import type { FormState } from "@/lib/seo/schema";

function isRedirectSignal(e: unknown): boolean {
  return typeof e === "object" && e !== null && typeof (e as { digest?: unknown }).digest === "string" && (e as { digest: string }).digest.startsWith("NEXT_REDIRECT");
}

/**
 * One-click "Create redirect" for a logged 404: reuses saveRedirect (validation, loop/chain/duplicate checks, audit),
 * then removes the 404 row. saveRedirect ends with redirect("/admin/redirects"), which we let propagate after cleanup.
 */
export async function createRedirectFromNotFound(prev: FormState, formData: FormData): Promise<FormState> {
  await requirePermission("seo:write");
  const fromPath = String(formData.get("fromPath") ?? "").slice(0, 300);
  try {
    return await saveRedirect(prev, formData);
  } catch (e) {
    if (isRedirectSignal(e) && fromPath) {
      await db.notFoundLog.deleteMany({ where: { path: fromPath } });
      revalidatePath("/admin/seo/404");
    }
    throw e;
  }
}

export async function dismissNotFound(formData: FormData): Promise<void> {
  const user = await requirePermission("seo:write");
  const path = String(formData.get("path") ?? "").slice(0, 300);
  if (!path) return;
  await db.notFoundLog.deleteMany({ where: { path } });
  await audit(user.id ?? null, "seo.404.dismiss", undefined, { path });
  revalidatePath("/admin/seo/404");
}

export async function clearNotFoundLog(): Promise<void> {
  const user = await requirePermission("seo:write");
  const { count } = await db.notFoundLog.deleteMany({});
  await audit(user.id ?? null, "seo.404.clear", undefined, { count });
  revalidatePath("/admin/seo/404");
}
