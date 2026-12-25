import type { Metadata } from "next";
import { Suspense } from "react";
import { CatalogSkeleton, CatalogView } from "@/components/shop/catalog/CatalogView";
import { parseCatalogParams, type RawSearchParams } from "@/lib/shop/catalog-params";
import { SearchPageBox } from "@/components/shop/search/SearchPageBox";

export const metadata: Metadata = { title: "Search", robots: { index: false, follow: true } };

async function Results({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const sp = await searchParams;
  const q = parseCatalogParams(sp).q;
  return (
    <>
      <p className="mb-4 text-sm text-muted" aria-live="polite">
        {q ? <>Showing results for <strong className="text-text">&ldquo;{q}&rdquo;</strong></> : "Type something to search the store."}
      </p>
      <CatalogView scope={{ kind: "all" }} searchParams={sp} basePath="/search" columns={4} searching />
    </>
  );
}

export default function SearchPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="mb-4 text-3xl font-semibold">Search</h1>
      <Suspense fallback={null}>
        <SearchPageBox />
      </Suspense>
      <Suspense fallback={<CatalogSkeleton columns={4} />}>
        <Results searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
