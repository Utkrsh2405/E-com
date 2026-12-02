import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/guard";
import { deleteCollection, updateCollection } from "@/lib/collections/actions";
import { parseMeta, parseRuleSet } from "@/lib/collections/rules";
import { COLLECTION_TEMPLATES } from "@/lib/collections/schema";
import { aiEnabledFor } from "@/lib/ai/assist";
import { Badge, PageHeader } from "@/components/ui";
import { CollectionForm } from "../collection-form";

export default async function EditCollectionPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("collections:write");
  await requirePermission("products:read");
  const { id } = await params;
  if (id.length > 64) notFound();
  const c = await db.collection.findUnique({
    where: { id },
    include: {
      seoMeta: true,
      products: {
        orderBy: [{ sortOrder: "asc" }, { productId: "asc" }],
        select: { product: { select: { id: true, title: true, status: true, media: { orderBy: { position: "asc" }, take: 1, select: { media: { select: { url: true } } } } } } },
      },
    },
  });
  if (!c) notFound();
  const template = (COLLECTION_TEMPLATES as readonly string[]).includes(c.templateId ?? "") ? (c.templateId as string) : "default";
  const meta = parseMeta(c.rules);
  // SeoMeta (read by the storefront) is authoritative if meta.seo is empty
  if (!meta.seo.title && c.seoMeta?.title) meta.seo.title = c.seoMeta.title;
  if (!meta.seo.description && c.seoMeta?.description) meta.seo.description = c.seoMeta.description;
  return (
    <div>
      <PageHeader
        title={c.title}
        description={`Edit collection details and its products.`}
        actions={<Badge tone={meta.status === "published" ? "success" : "neutral"}>{meta.status === "published" ? "Published" : "Draft"}</Badge>}
      />
      <CollectionForm
        aiEnabled={await aiEnabledFor("catalog")}
        action={updateCollection.bind(null, id)}
        onDelete={deleteCollection.bind(null, id)}
        initial={{
          title: c.title,
          slug: c.slug,
          type: c.type,
          template,
          ruleSet: parseRuleSet(c.rules),
          meta,
          products: c.products.map((p) => ({ id: p.product.id, title: p.product.title, status: p.product.status, image: p.product.media[0]?.media.url ?? null })),
        }}
      />
    </div>
  );
}
