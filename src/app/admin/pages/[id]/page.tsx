import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { aiEnabledFor } from "@/lib/ai/assist";
import { requirePermission } from "@/lib/guard";
import { idSchema } from "@/lib/pages/schema";
import { getPageForEditor, getPublishedPage } from "@/lib/pages/queries";
import { getThemeSettings } from "@/lib/pages/theme";
import { PageEditor } from "../page-editor";


export default async function EditPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ design?: string }> }) {
  const user = await requirePermission("pages:write");
  const { id } = await params;
  const { design } = await searchParams;
  if (!idSchema.safeParse(id).success) notFound();
  const [page, collections, theme, aiEnabled] = await Promise.all([
    // aiEnabledFor never throws; it resolves false when AI is unavailable.
    getPageForEditor(id),
    db.collection.findMany({ select: { slug: true, title: true }, orderBy: { title: "asc" }, take: 500 }),
    getThemeSettings(),
    aiEnabledFor("pages"),
  ]);
  if (!page) notFound();
  const live = page.isPublished ? await getPublishedPage(page.type, page.slug) : null;
  return (
    <PageEditor
      id={page.id}
      type={page.type}
      slug={page.slug}
      isPublished={page.isPublished}
      hasDraft={page.hasDraft}
      initialBlocks={page.blocks}
      collections={collections}
      theme={theme}
      openStarter={design === "1"}
      publishedBlocks={live?.blocks ?? null}
      aiEnabled={aiEnabled}
      canEditCode={user.permissions.includes("pages:code")}
    />
  );
}
