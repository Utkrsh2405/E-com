import type { Metadata } from "next";
import { Suspense } from "react";
import { CatalogSkeleton, CatalogView } from "@/components/shop/catalog/CatalogView";
import type { RawSearchParams } from "@/lib/shop/catalog-params";

export const metadata: Metadata = { title: "All products", alternates: { canonical: "/products" } };

async function Listing({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  return <CatalogView scope={{ kind: "all" }} searchParams={await searchParams} basePath="/products" columns={4} defaultSort="newest" />;
}

export default function ProductsPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="mb-8 text-3xl font-semibold sm:text-4xl">All products</h1>
      <Suspense fallback={<CatalogSkeleton columns={4} />}>
        <Listing searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
