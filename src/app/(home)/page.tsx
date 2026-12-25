import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BlockRenderer } from "@/components/blocks/registry";
import { ProductCard } from "@/components/shop/ProductCard";
import { resolveBlockData } from "@/lib/pages/data";
import { getPublishedPage } from "@/lib/pages/queries";
import { getPageSettings } from "@/lib/pages/settings";
import { pageMetadata } from "@/lib/pages/seo-metadata";
import { getActiveProducts } from "@/lib/shop/data";
import { getPopularCollections } from "@/lib/site/popular";

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata(await getPageSettings(null), "Home");
}

/** Shown until the merchant publishes a home page in the editor: real products and collections, no placeholder claims. */
async function DefaultHome() {
  const [products, collections] = await Promise.all([getActiveProducts(8).catch(() => []), getPopularCollections(4).catch(() => [])]);
  return (
    <>
      <section className="bg-[#0b473b] text-white">
        <div className="mx-auto grid grid-cols-1 max-w-6xl items-center gap-10 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-[1.25fr_1fr] lg:gap-16">
          <div>
            <h1 className="text-4xl font-semibold leading-[1.08] sm:text-6xl">Find something you will love.</h1>
            <p className="mt-5 max-w-lg text-lg text-white/85">Browse the full range, add what you like, and check out in a couple of minutes.</p>
            <Link href="/products" className="mt-8 inline-flex h-12 items-center rounded-lg bg-white px-6 font-medium text-[#0b473b] transition hover:bg-[#e2f0eb] active:translate-y-px focus-visible:outline-white">
              Shop all products
            </Link>
          </div>
          {collections.length > 0 && (
            <nav aria-labelledby="home-col" className="rounded-2xl bg-white/10 p-2">
              <h2 id="home-col" className="px-4 pb-2 pt-3 text-sm font-medium text-white/85">Shop by collection</h2>
              <ul>
                {collections.map((c) => (
                  <li key={c.slug}>
                    <Link href={`/collections/${encodeURIComponent(c.slug)}`} className="group flex items-center justify-between gap-4 rounded-xl px-4 py-3.5 text-lg font-medium transition-colors hover:bg-white/10 focus-visible:outline-white">
                      {c.title}
                      <span aria-hidden="true" className="transition-transform group-hover:translate-x-1">&rarr;</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </div>
      </section>
      {products.length > 0 && (
        <section aria-labelledby="home-new" className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <div className="mb-6 flex items-end justify-between gap-4">
            <h2 id="home-new" className="text-2xl font-semibold sm:text-3xl">New in store</h2>
            <Link href="/products" className="shrink-0 text-sm font-medium text-accent underline-offset-4 hover:underline">View all</Link>
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-4 md:gap-x-6">
            {products.map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        </section>
      )}
    </>
  );
}

async function HomeContent() {
  const page = await getPublishedPage("HOME", null);
  if (!page || !page.blocks.length) return <DefaultHome />;
  const ctx = await resolveBlockData(page.blocks);
  return <BlockRenderer blocks={page.blocks} ctx={ctx} />;
}

export default function HomePage() {
  return (
    <Suspense fallback={<div className="min-h-[60vh]" aria-busy="true" />}>
      <HomeContent />
    </Suspense>
  );
}
