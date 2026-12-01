import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";

/** Collections suggested on the 404 page: most products first. Cached; never throws. */
export async function getPopularCollections(limit = 6): Promise<{ title: string; slug: string }[]> {
  "use cache";
  cacheTag("collections");
  cacheLife("hours");
  try {
    const rows = await db.collection.findMany({
      select: { title: true, slug: true, _count: { select: { products: true } } },
      orderBy: { products: { _count: "desc" } },
      take: limit,
    });
    return rows.map((r) => ({ title: r.title, slug: r.slug }));
  } catch {
    return [];
  }
}
