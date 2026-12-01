import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { Breadcrumbs } from "@/components/ui/content";
import { requirePermission } from "@/lib/guard";
import { getPost } from "@/lib/blog/queries";
import BlogForm from "../blog-form";

export default async function EditBlogPostPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("pages:write");
  const { id } = await params;
  const p = await getPost(id);
  if (!p) notFound();
  return (
    <div>
      <Breadcrumbs items={[{ label: "Blog", href: "/admin/blog" }, { label: "Edit post" }]} />
      <PageHeader title={`Edit: ${p.title}`} description={`/blog/${p.slug}`} />
      <BlogForm initial={{ id: p.id, title: p.title, slug: p.slug, body: p.body, published: !!p.publishedAt }} />
    </div>
  );
}
