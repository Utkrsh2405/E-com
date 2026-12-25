import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { formatMoney } from "@/lib/markets/pricing";
import { clientIp, limitBy } from "@/lib/rate-limit";
import { productAvailable, searchScore, type CatalogProduct } from "@/lib/shop/catalog-engine";
import { getSearchableCollections, loadCatalogProducts } from "@/lib/shop/catalog";
import { getShopPricing } from "@/lib/shop/pricing";
import { withApiTiming } from "@/lib/speed/timing";

const querySchema = z.object({ q: z.string().trim().min(2).max(100) });
const idsSchema = z.array(z.string().regex(/^[A-Za-z0-9_-]{1,64}$/)).min(1).max(24);

const NO_STORE = { "Cache-Control": "private, no-store" };

function card(p: CatalogProduct, currency: string) {
  const cheapest = [...p.variants].sort((a, b) => a.price - b.price)[0];
  return {
    id: p.id,
    title: p.title,
    slug: p.slug,
    image: p.image ? { url: p.image.url, alt: p.image.alt } : null,
    price: cheapest ? formatMoney(cheapest.price, currency) : "",
    compare: cheapest?.compare && cheapest.compare > cheapest.price ? formatMoney(cheapest.compare, currency) : null,
    available: productAvailable(p),
  };
}

/**
 * GET /api/search?q=...   predictive search: max 8 products + 4 collections, priced for the shopper's market.
 * GET /api/search?ids=a,b  product cards by id (wishlist / recently viewed on the client), max 24.
 */
export const GET = withApiTiming("GET /api/search", async (req: Request) => {
  const url = new URL(req.url);
  const ip = clientIp(await headers());
  const idsParam = url.searchParams.get("ids");

  if (idsParam !== null) {
    if (!(await limitBy("search:ids", ip, 40, 60))) return NextResponse.json({ error: "rate_limited" }, { status: 429, headers: NO_STORE });
    const ids = idsSchema.safeParse(idsParam.split(",").filter(Boolean));
    if (!ids.success) return NextResponse.json({ products: [] }, { headers: NO_STORE });
    const sp = await getShopPricing();
    const all = await loadCatalogProducts(sp);
    const byId = new Map(all.map((p) => [p.id, p]));
    const products = ids.data.flatMap((id) => {
      const p = byId.get(id);
      return p ? [card(p, sp.currency)] : [];
    });
    return NextResponse.json({ products }, { headers: NO_STORE });
  }

  if (!(await limitBy("search", ip, 90, 60))) return NextResponse.json({ error: "rate_limited" }, { status: 429, headers: { ...NO_STORE, "Retry-After": "30" } });
  const parsed = querySchema.safeParse({ q: url.searchParams.get("q") ?? "" });
  if (!parsed.success) return NextResponse.json({ products: [], collections: [] }, { headers: NO_STORE });
  const { q } = parsed.data;

  const sp = await getShopPricing();
  const [all, collections] = await Promise.all([loadCatalogProducts(sp), getSearchableCollections()]);
  const products = all
    .map((p) => ({ p, s: searchScore(p, q) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || b.p.units - a.p.units)
    .slice(0, 8)
    .map((x) => card(x.p, sp.currency));
  const needle = q.toLowerCase();
  const cols = collections.filter((c) => c.title.toLowerCase().includes(needle)).slice(0, 4).map((c) => ({ title: c.title, slug: c.slug }));
  return NextResponse.json({ products, collections: cols }, { headers: NO_STORE });
});
