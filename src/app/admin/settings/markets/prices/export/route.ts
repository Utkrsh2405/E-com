import { db } from "@/lib/db";
import { audit, requirePermission, ForbiddenError } from "@/lib/guard";
import { toCsv } from "@/lib/markets/csv";
import { minorToMajorString, resolveVariantPrice } from "@/lib/markets/pricing";

const MAX_VARIANTS = 20_000;

/** GET ?market=<handle|all>  ->  CSV: sku,product,variant,market,currency,price,compare_price,base_price,effective_price */
export async function GET(req: Request) {
  try {
    const user = await requirePermission("markets:manage");
    const handle = (new URL(req.url).searchParams.get("market") ?? "all").toLowerCase().slice(0, 40);
    const primary = await db.market.findFirst({ where: { isPrimary: true }, select: { currency: true } });
    const base = primary?.currency ?? "INR";
    const markets = await db.market.findMany({
      where: { isPrimary: false, isActive: true, ...(handle !== "all" ? { handle } : {}) },
      orderBy: { name: "asc" },
    });
    if (!markets.length) return new Response("No matching non-primary market.", { status: 404 });
    const variants = await db.productVariant.findMany({
      take: MAX_VARIANTS,
      orderBy: [{ productId: "asc" }, { position: "asc" }, { sku: "asc" }],
      select: {
        sku: true,
        title: true,
        pricePaise: true,
        comparePaise: true,
        id: true,
        product: { select: { title: true } },
        marketPrices: { where: { marketId: { in: markets.map((m) => m.id) } }, select: { marketId: true, pricePaise: true, comparePaise: true } },
      },
    });
    const rows: (string | number | null)[][] = [["sku", "market", "price", "compare_price", "product", "variant", "currency", "base_price", "effective_price"]];
    for (const v of variants) {
      for (const m of markets) {
        const ex = v.marketPrices.find((p) => p.marketId === m.id) ?? null;
        const eff = resolveVariantPrice(v, m, ex, base);
        rows.push([
          v.sku,
          m.handle,
          ex ? minorToMajorString(ex.pricePaise, m.currency) : "",
          ex?.comparePaise ? minorToMajorString(ex.comparePaise, m.currency) : "",
          v.product.title,
          v.title ?? "",
          m.currency,
          minorToMajorString(v.pricePaise, base),
          minorToMajorString(eff.pricePaise, eff.currency),
        ]);
      }
    }
    await audit(user.id, "market.prices.export", undefined, { markets: markets.length, variants: variants.length });
    const name = `price-list-${handle === "all" ? "all-markets" : handle.replace(/[^a-z0-9-]/g, "")}.csv`;
    return new Response(toCsv(rows, [0, 4, 5]), {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="${name}"`,
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
      },
    });
  } catch (e) {
    if (e instanceof ForbiddenError) return new Response("Forbidden", { status: 403 });
    return new Response("Export failed", { status: 500 });
  }
}
