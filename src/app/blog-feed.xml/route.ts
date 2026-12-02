import { getPublishedPosts } from "@/lib/blog/data";
import { postUrl } from "@/lib/blog/seo";
import { siteUrl } from "@/lib/seo/schema";

const esc = (s: string) =>
  s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/** RSS feed. Lives outside /blog so it cannot clash with /blog/[slug]. */
export async function GET() {
  const base = siteUrl();
  const posts = await getPublishedPosts({ limit: 50, indexableOnly: true });
  const items = posts
    .map((p) => {
      const url = postUrl(base, p.slug);
      return `<item><title>${esc(p.title)}</title><link>${esc(url)}</link><guid isPermaLink="true">${esc(url)}</guid><pubDate>${new Date(p.publishedAt).toUTCString()}</pubDate>${p.category ? `<category>${esc(p.category)}</category>` : ""}<description>${esc(p.excerpt)}</description></item>`;
    })
    .join("");
  const xml = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Blog</title><link>${esc(`${base}/blog`)}</link><description>News and stories from the store.</description>${items}</channel></rss>`;
  return new Response(xml, {
    headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=0, s-maxage=600, stale-while-revalidate=3600" },
  });
}
