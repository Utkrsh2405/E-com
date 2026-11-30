import { chunk, renderUrlset } from "@/lib/site/sitemap-build";
import { getSitemapPlan } from "@/lib/site/sitemap-data";

const HEADERS = {
  "Content-Type": "application/xml; charset=utf-8",
  "Cache-Control": "public, max-age=0, s-maxage=600, stale-while-revalidate=3600",
};

/** /sitemaps/1.xml, /sitemaps/2.xml ... : one split file of the sitemap index. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = /^(\d{1,4})\.xml$/.exec(id);
  if (!m) return new Response("Not found", { status: 404 });
  const n = Number(m[1]);
  const plan = await getSitemapPlan();
  const part = chunk(plan.entries, plan.config.splitSize)[n - 1];
  if (plan.layout.mode === "single" || !part) return new Response("Not found", { status: 404 });
  return new Response(renderUrlset(part, plan.config.imageSitemap), { headers: HEADERS });
}
