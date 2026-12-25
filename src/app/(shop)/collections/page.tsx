import type { Metadata } from "next";
import Link from "next/link";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";
import { ProductImage } from "@/components/shop/ProductImage";
import { ButtonLink, EmptyState } from "@/components/ui";

export const metadata: Metadata = { title: "Collections", alternates: { canonical: "/collections" } };

async function getCollectionTiles() {
  "use cache";
  cacheTag("collections", "products");
  cacheLife("minutes");
  const rows = await db.collection.findMany({
    orderBy: { title: "asc" },
    take: 100,
    select: {
      title: true,
      slug: true,
      type: true,
      _count: { select: { products: true } },
      products: { take: 1, orderBy: { sortOrder: "asc" }, where: { product: { status: "ACTIVE" } }, select: { product: { select: { media: { take: 1, orderBy: { position: "asc" }, select: { media: { select: { url: true, altText: true, width: true, height: true } } } } } } } },
    },
  });
  return rows.map((c) => ({
    title: c.title,
    slug: c.slug,
    smart: c.type === "SMART",
    count: c._count.products,
    image: c.products[0]?.product.media[0]?.media ?? null,
  }));
}

export default async function CollectionsPage() {
  const tiles = await getCollectionTiles();
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="mb-8 text-3xl font-semibold sm:text-4xl">Collections</h1>
      {tiles.length === 0 ? (
        <EmptyState title="No collections yet" description="Browse the full range instead." action={<ButtonLink href="/products" variant="primary">Shop all products</ButtonLink>} />
      ) : (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 md:gap-x-6">
          {tiles.map((c, i) => (
            <li key={c.slug}>
              <Link href={`/collections/${c.slug}`} className="group block">
                <div className="overflow-hidden rounded-xl bg-surface-muted">
                  <ProductImage image={c.image ? { url: c.image.url, alt: c.image.altText, width: c.image.width, height: c.image.height } : null} priority={i < 3} className="aspect-[4/3] w-full transition duration-300 group-hover:scale-105" />
                </div>
                <h2 className="mt-3 text-lg font-medium underline-offset-4 group-hover:underline">{c.title}</h2>
                {!c.smart && <p className="text-sm text-muted">{c.count} {c.count === 1 ? "product" : "products"}</p>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
