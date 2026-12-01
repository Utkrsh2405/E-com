import { db } from "@/lib/db";
import type { SampleProduct } from "./market-form";

/** Data shared by the create/edit pages: conflict map, base currency, 5 sample products. */
export async function loadFormContext(marketId?: string) {
  const [others, primary, products] = await Promise.all([
    db.market.findMany({ where: { isActive: true, ...(marketId ? { id: { not: marketId } } : {}) }, select: { name: true, countries: true } }),
    db.market.findFirst({ where: { isPrimary: true }, select: { currency: true } }),
    db.product.findMany({
      where: { status: "ACTIVE", variants: { some: {} } },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        title: true,
        variants: {
          take: 1,
          orderBy: { position: "asc" },
          select: { pricePaise: true, comparePaise: true, marketPrices: marketId ? { where: { marketId }, select: { pricePaise: true, comparePaise: true }, take: 1 } : false },
        },
      },
    }),
  ]);
  const taken: Record<string, string> = {};
  for (const m of others) for (const c of m.countries) taken[c] ??= m.name;
  const samples: SampleProduct[] = products.map((p) => {
    const v = p.variants[0];
    const mp = "marketPrices" in v && Array.isArray(v.marketPrices) ? v.marketPrices[0] : undefined;
    return { title: p.title, pricePaise: v.pricePaise, comparePaise: v.comparePaise, explicit: mp ?? null };
  });
  return { taken, baseCurrency: primary?.currency ?? "INR", samples, hasPrimary: Boolean(primary) };
}
