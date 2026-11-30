import { DesignerShell } from "@/components/admin/site-designer/DesignerShell";
import { db } from "@/lib/db";
import { ForbiddenError, requirePermission } from "@/lib/guard";
import { getStoredMenu } from "@/lib/navigation/data";
import { FALLBACK_ITEMS } from "@/lib/navigation/schema";
import { readFooterEnvelope, readHeaderEnvelope } from "@/lib/site/config";
import { DEFAULT_FOOTER } from "@/lib/site/footer-schema";
import { buildDestinations, type DesignDoc } from "@/lib/site/header-editor";
import { DEFAULT_HEADER } from "@/lib/site/header-schema";

const titleFromSlug = (s: string) => s.replace(/[-_]+/g, " ").replace(/^\w/, (c) => c.toUpperCase());

export default async function HeaderFooterDesignerPage() {
  try {
    await requirePermission("settings:manage");
  } catch (e) {
    if (!(e instanceof ForbiddenError)) throw e;
    await requirePermission("pages:write");
  }
  const [hEnv, fEnv, headerMenu, footerMenu, collections, pages] = await Promise.all([
    readHeaderEnvelope(),
    readFooterEnvelope(),
    getStoredMenu("header"),
    getStoredMenu("footer"),
    db.collection.findMany({ select: { title: true, slug: true }, orderBy: { title: "asc" }, take: 100 }).catch(() => []),
    db.pageLayout.findMany({ where: { type: "CUSTOM_PAGE", slug: { not: null } }, select: { slug: true }, take: 100 }).catch(() => []),
  ]);
  const hm = headerMenu?.length ? headerMenu : FALLBACK_ITEMS;
  const fm = footerMenu?.length ? footerMenu : FALLBACK_ITEMS;
  // What visitors see right now. Menus have no draft: they are always the stored (live) ones.
  const published: DesignDoc = { header: hEnv.published ?? DEFAULT_HEADER, footer: fEnv.published ?? DEFAULT_FOOTER, headerMenu: hm, footerMenu: fm };
  const initial: DesignDoc = { ...published, header: hEnv.draft ?? published.header, footer: fEnv.draft ?? published.footer };
  const destinations = buildDestinations(
    collections,
    pages.flatMap((p) => (p.slug ? [{ title: titleFromSlug(p.slug), slug: p.slug }] : [])),
  );
  return <DesignerShell initial={initial} published={published} destinations={destinations} />;
}
