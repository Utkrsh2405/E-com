import { revalidatePath, revalidateTag } from "next/cache";

/** Invalidate storefront + admin caches for collections. Not a Server Action (no "use server"). */
export function bustCollections(...slugs: string[]) {
  revalidateTag("collections", "max");
  for (const s of new Set(slugs)) revalidateTag(`collection:${s}`, "max");
  revalidatePath("/admin/collections");
}
