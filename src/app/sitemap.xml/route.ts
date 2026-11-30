import { siteUrl } from "@/lib/seo/schema";
import { renderIndex, renderUrlset } from "@/lib/site/sitemap-build";
import { getSitemapPlan } from "@/lib/site/sitemap-data";

const HEADERS = {
  "Content-Type": "application/xml; charset=utf-8",
  "Cache-Control": "public, max-age=0, s-maxage=600, stale-while-revalidate=3600",
};

/** /sitemap.xml: a plain urlset, or a sitemap index pointing at /sitemaps/N.xml when the URL count exceeds the split size. */
export async function GET() {
  const plan = await getSitemapPlan();
  if (plan.layout.mode === "single") {
    return new Response(renderUrlset(plan.entries, plan.config.imageSitemap), { headers: HEADERS });
  }
  const base = siteUrl();
  const locs = Array.from({ length: plan.layout.chunks }, (_, i) => ({ loc: `${base}/sitemaps/${i + 1}.xml`, lastmod: null }));
  return new Response(renderIndex(locs), { headers: HEADERS });
}
