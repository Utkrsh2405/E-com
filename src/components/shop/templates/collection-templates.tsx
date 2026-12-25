import Link from "next/link";
import { Suspense } from "react";
import type { CollectionDetail } from "@/lib/shop/data";
import type { RawSearchParams } from "@/lib/shop/catalog-params";
import { CatalogSkeleton, CatalogView } from "../catalog/CatalogView";
import { ProductImage } from "../ProductImage";

export type CollectionTemplateProps = { collection: CollectionDetail; searchParams?: RawSearchParams };

const Heading = ({ title, count, center = false }: { title: string; count?: number; center?: boolean }) => (
  <header className={`mb-6 ${center ? "text-center" : ""}`}>
    <nav aria-label="Breadcrumb" className="mb-2 text-xs text-muted">
      <Link href="/" className="hover:underline">Home</Link> / <Link href="/collections" className="hover:underline">Collections</Link> / <span aria-current="page">{title}</span>
    </nav>
    <h1 className="text-3xl font-semibold sm:text-4xl">{title}</h1>
    {count !== undefined && <p className="mt-1 text-sm text-muted">{count} {count === 1 ? "product" : "products"}</p>}
  </header>
);

function Faceted({ collection, searchParams, columns, layout, wide }: CollectionTemplateProps & { columns: 3 | 4; layout: "sidebar" | "top"; wide?: boolean }) {
  return (
    <div className={`mx-auto ${wide ? "max-w-7xl" : "max-w-6xl"} px-4 py-10 sm:px-6`}>
      <Heading title={collection.title} count={collection.products.length} />
      <Suspense fallback={<CatalogSkeleton columns={columns} />}>
        <CatalogView scope={{ kind: "collection", slug: collection.slug }} searchParams={searchParams ?? {}} basePath={`/collections/${collection.slug}`} columns={columns} layout={layout} />
      </Suspense>
    </div>
  );
}

/** Default: 3-up grid with sidebar filters. */
export const DefaultCollection = (p: CollectionTemplateProps) => <Faceted {...p} columns={3} layout="sidebar" />;

/** Wide 4-up grid, filters in the sidebar. */
export const Grid4Collection = (p: CollectionTemplateProps) => <Faceted {...p} columns={4} layout="sidebar" wide />;

/** Sidebar filter layout (kept as a distinct template id). */
export const SidebarFilterCollection = (p: CollectionTemplateProps) => <Faceted {...p} columns={3} layout="sidebar" />;

export function EditorialLookbookCollection({ collection }: CollectionTemplateProps) {
  return (
    <div className="mx-auto max-w-5xl space-y-12 px-4 py-10 sm:px-6">
      <h1 className="text-center text-5xl font-light tracking-tight">{collection.title}</h1>
      {collection.products.length === 0 && <p className="text-center text-muted">No products in this collection yet.</p>}
      {collection.products.map((p, i) => (
        <Link key={p.id} href={`/products/${p.slug}`} className={`grid items-center gap-6 md:grid-cols-2 ${i % 2 ? "md:[&>*:first-child]:order-2" : ""}`}>
          <ProductImage image={p.image} className="aspect-[4/5] w-full" priority={i === 0} />
          <div>
            <h2 className="text-2xl">{p.title}</h2>
          </div>
        </Link>
      ))}
    </div>
  );
}
