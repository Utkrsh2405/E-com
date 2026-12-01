import { db } from "@/lib/db";
import { ForbiddenError, requirePermission } from "@/lib/guard";
import { readAnnouncement } from "@/lib/site/announcement-data";
import { AnnouncementEditor, type LinkOption } from "@/components/admin/site-designer/announcement/AnnouncementEditor";

export const metadata = { title: "Announcement bar" };

export default async function AnnouncementPage() {
  try {
    await requirePermission("settings:manage");
  } catch (e) {
    if (!(e instanceof ForbiddenError)) throw e;
    await requirePermission("pages:write");
  }
  const [{ config, source }, collections, pages] = await Promise.all([
    readAnnouncement(),
    db.collection.findMany({ select: { title: true, slug: true }, orderBy: { title: "asc" }, take: 100 }).catch(() => []),
    db.pageLayout
      .findMany({ where: { type: "CUSTOM_PAGE", isPublished: true }, select: { slug: true }, orderBy: { slug: "asc" }, take: 100 })
      .catch(() => []),
  ]);
  const options: LinkOption[] = [
    { value: "/", label: "Home" },
    { value: "/products", label: "All products" },
    ...collections.map((c) => ({ value: `/collections/${c.slug}`, label: `Collection: ${c.title}` })),
    ...pages.filter((p) => p.slug && !p.slug.startsWith("__")).map((p) => ({ value: `/pages/${p.slug}`, label: `Page: ${p.slug}` })),
  ];
  return <AnnouncementEditor initial={config} options={options} imported={source === "legacy"} />;
}
