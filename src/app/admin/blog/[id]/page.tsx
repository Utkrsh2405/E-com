import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { Breadcrumbs } from "@/components/ui/content";
import { requirePermission } from "@/lib/guard";
import { getPost, listTaxonomy } from "@/lib/blog/queries";
import { getSiteUrl } from "@/lib/site-url";
import { effectiveStatus } from "@/lib/blog/visibility";
import { aiEnabledFor } from "@/lib/ai/assist";
import BlogForm from "../blog-form";

export default async function EditBlogPostPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("pages:write");
  const { id } = await params;
  const [p, tax, aiEnabled] = await Promise.all([getPost(id), listTaxonomy(), aiEnabledFor("blog")]);
  if (!p) notFound();
  return (
    <div>
      <Breadcrumbs items={[{ label: "Blog", href: "/admin/blog" }, { label: "Edit post" }]} />
      <PageHeader title="Edit post" description={`/blog/${p.slug}`} />
      <BlogForm
        aiEnabled={aiEnabled}
        siteUrl={getSiteUrl()}
        categories={tax.categories.map((c) => c.name)}
        tagSuggestions={tax.tags.map((t) => t.name)}
        initial={{
          id: p.id,
          title: p.title,
          slug: p.slug,
          body: p.body,
          excerpt: p.excerpt ?? "",
          featuredImage: p.featuredImage ?? "",
          featuredImageAlt: p.featuredImageAlt ?? "",
          authorName: p.authorName ?? "",
          category: p.category ?? "",
          tags: p.tags,
          status: effectiveStatus(p),
          publishedAt: p.publishedAt ? p.publishedAt.toISOString() : null,
          updatedAt: p.updatedAt.toISOString(),
          seoTitle: p.seoTitle ?? "",
          seoDescription: p.seoDescription ?? "",
          seoKeywords: p.seoKeywords,
          canonicalUrl: p.canonicalUrl ?? "",
          ogImage: p.ogImage ?? "",
          noindex: p.noindex,
        }}
      />
    </div>
  );
}
