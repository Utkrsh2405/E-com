import { PageHeader } from "@/components/ui";
import { Breadcrumbs } from "@/components/ui/content";
import { requirePermission } from "@/lib/guard";
import BlogForm from "../blog-form";

export default async function NewBlogPostPage() {
  await requirePermission("pages:write");
  return (
    <div>
      <Breadcrumbs items={[{ label: "Blog", href: "/admin/blog" }, { label: "New post" }]} />
      <PageHeader title="New post" description="Write in markdown. Save as a draft or publish straight away." />
      <BlogForm />
    </div>
  );
}
