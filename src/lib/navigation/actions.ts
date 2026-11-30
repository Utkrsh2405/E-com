"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { db } from "@/lib/db";
import { audit, requirePermission } from "@/lib/guard";
import { handleSchema, navItemsSchema } from "./schema";

export type NavState = { error?: string; ok?: boolean } | undefined;

export async function saveMenu(_prev: NavState, formData: FormData): Promise<NavState> {
  const user = await requirePermission("pages:write");
  const handle = handleSchema.safeParse(formData.get("handle"));
  if (!handle.success) return { error: "Unknown menu" };
  let raw: unknown;
  try {
    raw = JSON.parse(String(formData.get("items") ?? "[]"));
  } catch {
    return { error: "Malformed items payload" };
  }
  const parsed = navItemsSchema.safeParse(raw);
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    const nums = i.path.filter((p): p is number => typeof p === "number").map((p) => p + 1);
    return { error: `${nums.length ? `Item ${nums.join(".")}: ` : ""}${i.message}` };
  }
  const items = parsed.data.map((it) => (it.children?.length ? it : { label: it.label, href: it.href }));
  await db.navigationMenu.upsert({
    where: { handle: handle.data },
    create: { handle: handle.data, items },
    update: { items },
  });
  await audit(user.id, "navigation.save", { type: "NavigationMenu", id: handle.data }, { count: items.length });
  revalidateTag("navigation", "max");
  revalidatePath("/admin/navigation");
  return { ok: true };
}
