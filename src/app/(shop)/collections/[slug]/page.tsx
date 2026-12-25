import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { renderCollectionTemplate } from "@/components/shop/templates";
import { CatalogSkeleton } from "@/components/shop/catalog/CatalogView";
import { getCollectionBySlug } from "@/lib/shop/data";
import { isValidSlug } from "@/lib/shop/format";
import type { RawSearchParams } from "@/lib/shop/catalog-params";
import { resolveTemplateId } from "@/lib/design/resolve";
import { getSeoDefaults } from "@/lib/seo/data";
import { buildMetadata } from "@/lib/seo/metadata";
import { JsonLd } from "@/lib/seo/jsonld";
import { breadcrumbJsonLd } from "@/lib/seo/jsonld";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<RawSearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { slug } = await params;
  if (!isValidSlug(slug)) return {};
  const c = await getCollectionBySlug(slug);
  if (!c) return {};
  return buildMetadata(c.seo, {
    title: c.title,
    description: c.seo?.description ?? `Shop ${c.title}. ${c.products.length} products.`,
    path: `/collections/${c.slug}`,
    image: c.products.find((p) => p.image)?.image?.url,
    defaults: await getSeoDefaults(),
  });
}

async function CollectionContent({ params, searchParams }: Props) {
  const { slug } = await params;
  if (!isValidSlug(slug)) notFound();
  const collection = await getCollectionBySlug(slug);
  if (!collection) notFound();
  const sp = await searchParams;
  const templateId = await resolveTemplateId(collection.templateId, "collection");
  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Home", path: "/" },
          { name: "Collections", path: "/collections" },
          { name: collection.title, path: `/collections/${collection.slug}` },
        ])}
      />
      {renderCollectionTemplate(templateId, { collection, searchParams: sp })}
    </>
  );
}

export default function CollectionPage(props: Props) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-6xl px-4 py-10 sm:px-6"><CatalogSkeleton /></div>}>
      <CollectionContent {...props} />
    </Suspense>
  );
}
