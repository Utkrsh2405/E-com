// Server only: SEO checks computed from the store's own data.
import { publicWhere } from "@/lib/blog/visibility";
import { db } from "@/lib/db";
import { metaRowSlug, parsePageSettings } from "@/lib/pages/settings-shared";
import { getSiteUrl, isPublicSiteUrl } from "@/lib/site-url";

export type SeoCheck = {
  id: string;
  label: string;
  status: "pass" | "warn" | "fail";
  detail: string;
  href: string;
  examples?: { label: string; href: string }[];
};

const SHOW = 5;
const blank = (field: string) => [{ [field]: null }, { [field]: "" }];
const missingSeoMeta = {
  OR: [{ seoMetaId: null }, { seoMeta: { is: { OR: [...blank("title"), ...blank("description")] } } }],
};

function contentCheck(id: string, label: string, href: string, count: number, total: number, examples: SeoCheck["examples"]): SeoCheck {
  return {
    id,
    label,
    href,
    status: count === 0 ? "pass" : "warn",
    detail: total === 0 ? "Nothing to check yet." : count === 0 ? `All ${total} are complete.` : `${count} of ${total} are missing an SEO title or description.`,
    examples,
  };
}

async function products(): Promise<SeoCheck> {
  const where = { status: "ACTIVE" as const, ...missingSeoMeta };
  const [count, total, rows] = await Promise.all([
    db.product.count({ where }),
    db.product.count({ where: { status: "ACTIVE" } }),
    db.product.findMany({ where, select: { id: true, title: true }, take: SHOW, orderBy: { updatedAt: "desc" } }),
  ]);
  return contentCheck("products", "Active products", "/admin/products", count, total, rows.map((r) => ({ label: r.title, href: `/admin/products/${r.id}` })));
}

async function collections(): Promise<SeoCheck> {
  const [count, total, rows] = await Promise.all([
    db.collection.count({ where: missingSeoMeta }),
    db.collection.count(),
    db.collection.findMany({ where: missingSeoMeta, select: { id: true, title: true }, take: SHOW, orderBy: { updatedAt: "desc" } }),
  ]);
  return contentCheck("collections", "Collections", "/admin/collections", count, total, rows.map((r) => ({ label: r.title, href: `/admin/collections/${r.id}` })));
}

async function pages(): Promise<SeoCheck> {
  const list = await db.pageLayout.findMany({
    where: { isPublished: true, OR: [{ type: "HOME" }, { type: "CUSTOM_PAGE", NOT: { slug: { startsWith: "__" } } }] },
    select: { id: true, type: true, slug: true },
    take: 2000,
  });
  const metaKey = (p: (typeof list)[number]) => metaRowSlug(p.type === "HOME" ? null : p.slug);
  const metas = await db.pageLayout.findMany({
    where: { type: "CUSTOM_PAGE", slug: { in: list.map(metaKey) } },
    select: { slug: true, jsonBlocks: true },
  });
  const bySlug = new Map(metas.map((m) => [m.slug, parsePageSettings(m.jsonBlocks)]));
  const missing = list.filter((p) => {
    const s = bySlug.get(metaKey(p));
    return !s?.title || !s.description;
  });
  return contentCheck("pages", "Published pages", "/admin/pages", missing.length, list.length,
    missing.slice(0, SHOW).map((p) => ({ label: p.type === "HOME" ? "Home page" : (p.slug ?? p.id), href: `/admin/pages/${p.id}` })));
}

async function posts(): Promise<SeoCheck> {
  const published = publicWhere(new Date());
  const where = { ...published, OR: [...blank("seoTitle"), ...blank("seoDescription")] };
  const [count, total, rows] = await Promise.all([
    db.blogPost.count({ where }),
    db.blogPost.count({ where: published }),
    db.blogPost.findMany({ where, select: { id: true, title: true }, take: SHOW, orderBy: { publishedAt: "desc" } }),
  ]);
  return contentCheck("posts", "Blog posts", "/admin/blog", count, total, rows.map((r) => ({ label: r.title, href: `/admin/blog/${r.id}` })));
}

async function imageAlt(): Promise<SeoCheck> {
  const image = { mimeType: { startsWith: "image/" } };
  const [missing, total] = await Promise.all([
    db.mediaAsset.count({ where: { ...image, OR: [{ altText: null }, { altText: "" }] } }),
    db.mediaAsset.count({ where: image }),
  ]);
  return {
    id: "alt",
    label: "Image alt text",
    href: "/admin/media",
    status: missing === 0 ? "pass" : "warn",
    detail: total === 0 ? "No images in the media library yet." : missing === 0 ? `All ${total} images have alt text.` : `${missing} of ${total} images have no alt text.`,
  };
}

/** Our own server, never derived from the request Host header (same rule as src/proxy.ts). */
function selfBase(): string {
  const base = process.env.INTERNAL_BASE_URL || (process.env.VERCEL ? getSiteUrl() : `http://127.0.0.1:${process.env.PORT || 3000}`);
  return base.replace(/\/+$/, "");
}

async function fetchOwn(path: string): Promise<string | null> {
  try {
    const res = await fetch(selfBase() + path, { cache: "no-store", signal: AbortSignal.timeout(5000) });
    return res.ok ? await res.text() : null;
  } catch {
    return null;
  }
}

async function sitemap(): Promise<SeoCheck> {
  const body = await fetchOwn("/sitemap.xml");
  const ok = !!body && /<(urlset|sitemapindex)[\s>]/.test(body);
  return { id: "sitemap", label: "Sitemap", href: "/admin/settings/sitemap", status: ok ? "pass" : "fail", detail: ok ? "/sitemap.xml is available." : "/sitemap.xml did not return a valid sitemap." };
}

async function robots(): Promise<SeoCheck> {
  const body = await fetchOwn("/robots.txt");
  const blocksAll = !!body && /^user-agent:\s*\*\s*$(?:\r?\n(?!user-agent:).*)*?\r?\ndisallow:\s*\/\s*$/im.test(body);
  return {
    id: "robots",
    label: "robots.txt",
    href: "/admin/seo",
    status: body === null || blocksAll ? "fail" : "pass",
    detail: body === null ? "/robots.txt is not available." : blocksAll ? "robots.txt blocks every page from search engines." : "/robots.txt is available.",
  };
}

function siteUrlCheck(): SeoCheck {
  const url = getSiteUrl();
  const ok = isPublicSiteUrl(url);
  return {
    id: "site-url",
    label: "Public site address",
    href: "/admin/seo",
    status: ok ? "pass" : "fail",
    detail: ok ? url : `Set NEXT_PUBLIC_SITE_URL to your public https address (currently ${url}). Sitemap and share links depend on it.`,
  };
}

/** Each check fails on its own so one broken query does not hide the others. */
export async function getSeoHealth(): Promise<{ checks: SeoCheck[]; failed: number }> {
  const results = await Promise.allSettled([Promise.resolve(siteUrlCheck()), sitemap(), robots(), products(), collections(), pages(), posts(), imageAlt()]);
  const checks = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
  return { checks, failed: results.length - checks.length };
}
