import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";
import { publicWhere } from "@/lib/blog/visibility";
import { getSeoDefaults } from "@/lib/seo/data";
import { siteUrl } from "@/lib/seo/schema";
import { getSetting, settingTag } from "@/lib/settings/store";
import { buildLlmsFullTxt, buildLlmsTxt, LLMS_KEY, parseLlmsSettings, type LlmsInput, type LlmsSettings } from "./llms";

export const readLlmsSettings = (): Promise<LlmsSettings> => getSetting(LLMS_KEY, parseLlmsSettings, parseLlmsSettings(null));

const POLICY = /privacy|terms|refund|return|shipping|polic|faq|contact|about/i;

function profileText(v: unknown): { name: string | null; summary: string | null } {
  if (!v || typeof v !== "object") return { name: null, summary: null };
  const o = v as Record<string, unknown>;
  const pick = (...keys: string[]) => {
    for (const k of keys) if (typeof o[k] === "string" && (o[k] as string).trim()) return (o[k] as string).trim();
    return null;
  };
  return { name: pick("name", "storeName", "siteName", "title"), summary: pick("description", "tagline", "summary", "about") };
}

/** Gathers store profile + collections + top products + policy pages. Failures degrade to a minimal document. */
export async function loadLlmsInput(opts: { productLimit: number }): Promise<LlmsInput> {
  const base = siteUrl();
  let name = "Store";
  let summary = "";
  try {
    const [profile, seo] = await Promise.all([getSetting("store-profile", profileText, { name: null, summary: null }), getSeoDefaults()]);
    name = profile.name ?? seo.siteName ?? seo.orgName ?? name;
    summary = profile.summary ?? "";
  } catch {
    /* keep defaults */
  }
  try {
    const [collections, products, pages, blog] = await Promise.all([
      db.collection.findMany({ select: { title: true, slug: true }, orderBy: { updatedAt: "desc" }, take: 50 }),
      db.product.findMany({
        where: { status: "ACTIVE" },
        select: { title: true, slug: true, description: true, variants: { select: { pricePaise: true }, orderBy: { pricePaise: "asc" }, take: 1 } },
        orderBy: { updatedAt: "desc" },
        take: opts.productLimit,
      }),
      db.pageLayout.findMany({ where: { type: "CUSTOM_PAGE", isPublished: true, slug: { not: null } }, select: { slug: true }, take: 200 }),
      db.blogPost.findMany({ where: { ...publicWhere(new Date()), noindex: false }, select: { title: true, slug: true }, orderBy: { publishedAt: "desc" }, take: 20 }),
    ]);
    let fmt: ((minor: number) => string) | null = null;
    try {
      const m = await import("@/lib/markets");
      const cur = await m.getBaseCurrency();
      fmt = (minor) => m.formatMoney(minor, cur);
    } catch {
      fmt = null;
    }
    const policies = pages
      .filter((p) => p.slug && !p.slug.startsWith("__") && POLICY.test(p.slug))
      .map((p) => ({ title: (p.slug as string).replace(/[-_]+/g, " ").replace(/^./, (c) => c.toUpperCase()), path: `/pages/${encodeURIComponent(p.slug as string)}` }));
    if (!summary) summary = `${name} online store: browse collections and products.`;
    return {
      name,
      summary,
      siteUrl: base,
      collections,
      products: products.map((p) => ({ title: p.title, slug: p.slug, description: p.description, price: fmt && p.variants[0] ? `From ${fmt(p.variants[0].pricePaise)}` : null })),
      policies,
      blog,
    };
  } catch {
    return { name, summary, siteUrl: base, collections: [], products: [], policies: [], blog: [] };
  }
}

export async function generateLlms(kind: "llms" | "full"): Promise<string> {
  const input = await loadLlmsInput({ productLimit: kind === "full" ? 300 : 30 });
  return kind === "full" ? buildLlmsFullTxt(input) : buildLlmsTxt(input);
}

/** Public content: stored custom text when set, otherwise auto-generated. Cached; revalidated by tags. */
export async function getLlmsContent(kind: "llms" | "full"): Promise<string> {
  "use cache";
  cacheTag(settingTag(LLMS_KEY), "products", "collections", "pages", "blog");
  cacheLife("hours");
  const s = await readLlmsSettings();
  const custom = kind === "full" ? s.full : s.llms;
  const auto = kind === "full" ? s.fullAuto : s.llmsAuto;
  if (!auto && custom.trim()) return custom;
  return generateLlms(kind);
}
