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
    <div className="mx-auto max-w-7xl p-4 sm:p-6">
      <h1 className="mb-6 text-3xl font-semibold">All products</h1>
      <Suspense fallback={<CatalogSkeleton columns={4} />}>
        <Listing searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
