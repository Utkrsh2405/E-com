import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BlockRenderer } from "@/components/blocks/registry";
import { resolveBlockData } from "@/lib/pages/data";
import { getPublishedPage } from "@/lib/pages/queries";
import { getPageSettings } from "@/lib/pages/settings";
import { pageMetadata } from "@/lib/pages/seo-metadata";

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata(await getPageSettings(null), "Home");
}

async function HomeContent() {
  const page = await getPublishedPage("HOME", null);
  if (!page || !page.blocks.length) {
    // Graceful fallback when no published HOME layout exists.
    return (
      <section className="mx-auto max-w-5xl px-6 py-24 text-center">
        <h1 className="text-4xl font-semibold">Welcome to our store</h1>
        <p className="mt-3 text-neutral-600">Browse our latest products.</p>
        <Link href="/products" className="mt-6 inline-block rounded bg-black px-5 py-2.5 text-sm font-medium text-white">
          Shop now
        </Link>
      </section>
    );
  }
  const ctx = await resolveBlockData(page.blocks);
  return <BlockRenderer blocks={page.blocks} ctx={ctx} />;
}

export default function HomePage() {
  return (
    <Suspense fallback={<div className="p-6">Loading...</div>}>
      <HomeContent />
    </Suspense>
  );
}
