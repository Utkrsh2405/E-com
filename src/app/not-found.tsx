import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { NotFoundReporter } from "@/components/nav/NotFoundReporter";
import { SiteFooter } from "@/components/nav/SiteFooter";
import { SiteHeader } from "@/components/nav/SiteHeader";
import { getPopularCollections } from "@/lib/site/popular";

export const metadata: Metadata = { title: "Page not found", robots: { index: false, follow: true } };

async function PopularCollections() {
  const items = await getPopularCollections();
  if (!items.length) return null;
  return (
    <section aria-labelledby="nf-popular" className="mt-10">
      <h2 id="nf-popular" className="text-sm font-semibold uppercase tracking-wide text-neutral-500">
        Popular collections
      </h2>
      <ul className="mt-3 flex flex-wrap justify-center gap-2">
        {items.map((c) => (
          <li key={c.slug}>
            <Link href={`/collections/${encodeURIComponent(c.slug)}`} className="inline-flex rounded-full border border-neutral-300 px-4 py-2 text-sm hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-offset-2">
              {c.title}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function NotFound() {
  return (
    <>
      <Suspense fallback={<div className="h-14 border-b border-neutral-200" />}>
        <SiteHeader />
      </Suspense>
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center px-4 py-20 text-center">
        <p className="text-sm font-semibold text-neutral-500">Error 404</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">We could not find that page</h1>
        <p className="mt-3 text-neutral-600">The link may be old or mistyped. Try searching, or head back to the shop.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/" className="inline-flex h-11 items-center rounded-md bg-neutral-900 px-5 text-sm font-medium text-white hover:bg-neutral-700 focus-visible:outline-2 focus-visible:outline-offset-2">
            Back to home
          </Link>
          <Link href="/search" className="inline-flex h-11 items-center rounded-md border border-neutral-300 px-5 text-sm font-medium hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-offset-2">
            Search the store
          </Link>
          <Link href="/products" className="inline-flex h-11 items-center rounded-md border border-neutral-300 px-5 text-sm font-medium hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-offset-2">
            All products
          </Link>
        </div>
        <Suspense fallback={null}>
          <PopularCollections />
        </Suspense>
        <NotFoundReporter />
      </main>
      <Suspense fallback={null}>
        <SiteFooter />
      </Suspense>
    </>
  );
}
