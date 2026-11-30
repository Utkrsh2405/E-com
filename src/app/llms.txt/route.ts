import { getLlmsContent } from "@/lib/site/llms-data";

export async function GET() {
  const body = await getLlmsContent("llms");
  return new Response(body, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400", "X-Content-Type-Options": "nosniff" },
  });
}
