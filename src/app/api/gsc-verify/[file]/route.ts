import { getGscConfig } from "@/lib/gsc/config";
import { FILE_RE, verificationFileBody } from "@/lib/gsc/verify";

/** Serves /google<hex>.html (rewritten here by next.config.ts) with the exact text Google expects. 404 for anything else. */
export async function GET(_req: Request, ctx: { params: Promise<{ file: string }> }) {
  const { file } = await ctx.params;
  const notFound = () => new Response("Not found", { status: 404 });
  if (!FILE_RE.test(file)) return notFound();
  const cfg = await getGscConfig().catch(() => null);
  if (!cfg?.isActive || cfg.htmlFile !== file) return notFound();
  return new Response(verificationFileBody(file), {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=0, s-maxage=300" },
  });
}
