import { PageHeader } from "@/components/ui";
import { Breadcrumbs } from "@/components/ui/content";
import { requirePermission } from "@/lib/guard";
import { listTaxonomy } from "@/lib/blog/queries";
import { getSiteUrl } from "@/lib/site-url";
import { aiEnabledFor } from "@/lib/ai/assist";
import BlogForm from "../blog-form";

export default async function NewBlogPostPage() {
  await requirePermission("pages:write");
  const [tax, aiEnabled] = await Promise.all([listTaxonomy(), aiEnabledFor("blog")]);
  return (
    <div>
      <Breadcrumbs items={[{ label: "Blog", href: "/admin/blog" }, { label: "New post" }]} />
      <PageHeader title="New post" description="Write in markdown. Save a draft, publish now or schedule it." />
      <BlogForm aiEnabled={aiEnabled} siteUrl={getSiteUrl()} categories={tax.categories.map((c) => c.name)} tagSuggestions={tax.tags.map((t) => t.name)} />
    </div>
  );
}
