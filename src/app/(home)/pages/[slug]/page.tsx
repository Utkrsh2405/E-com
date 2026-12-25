import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BlockRenderer, type Block } from "@/components/blocks/registry";
import { flatten } from "@/components/blocks/tree";
import { resolveBlockData } from "@/lib/pages/data";
import { getPublishedPage } from "@/lib/pages/queries";
import { PAGE_SLUG_RE } from "@/lib/pages/schema";
import { getPageSettings } from "@/lib/pages/settings";
import { pageMetadata } from "@/lib/pages/seo-metadata";

type Props = { params: Promise<{ slug: string }> };

/** Page title for search engines: the main heading, wherever it sits in the layout. */
function titleFor(slug: string, blocks: Block[]) {
  const all = flatten(blocks);
  const main = all.find((b) => b.type === "HeroBanner")?.props.heading ?? all.find((b) => b.type === "Heading" && b.props.level === "h1")?.props.text;
  const h = typeof main === "string" ? main : "";
  return h || slug.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  if (!PAGE_SLUG_RE.test(slug) || slug.length > 100) return {};
  const page = await getPublishedPage("CUSTOM_PAGE", slug);
  if (!page) return {};
  return pageMetadata(await getPageSettings(slug), titleFor(slug, page.blocks));
}

async function PageContent({ params }: Props) {
  const { slug } = await params;
  if (!PAGE_SLUG_RE.test(slug) || slug.length > 100) notFound();
  const page = await getPublishedPage("CUSTOM_PAGE", slug);
  if (!page) notFound();
  const ctx = await resolveBlockData(page.blocks);
  return <BlockRenderer blocks={page.blocks} ctx={ctx} />;
}

export default function CustomPage({ params }: Props) {
  return (
    <Suspense fallback={<div className="p-6">Loading...</div>}>
      <PageContent params={params} />
    </Suspense>
  );
}
