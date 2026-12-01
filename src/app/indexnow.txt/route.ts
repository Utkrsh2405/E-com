import { getIndexNowKey } from "@/lib/site/sitemap-data";

/** IndexNow ownership proof: serves the configured key as plain text (referenced via keyLocation on submit). */
export async function GET() {
  const key = await getIndexNowKey();
  if (!key) return new Response("Not found", { status: 404 });
  return new Response(key, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=0, s-maxage=3600" } });
}
