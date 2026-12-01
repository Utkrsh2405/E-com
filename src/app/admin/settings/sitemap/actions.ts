"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { audit } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { siteUrl } from "@/lib/seo/schema";
import { setSetting } from "@/lib/settings/store";
import { requireAny } from "@/lib/site/guard-any";
import { SITEMAP_KEY, sitemapConfigSchema } from "@/lib/site/sitemap-config";
import { computeSitemapPlan, readSitemapConfig } from "@/lib/site/sitemap-data";

export type Result = { ok: true; message: string } | { ok: false; error: string };

const guard = () => requireAny("settings:manage", "seo:write");

export async function saveSitemapConfig(input: unknown): Promise<Result> {
  const user = await guard();
  const parsed = sitemapConfigSchema.safeParse(input);
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    return { ok: false, error: `${i.path.join(".") || "config"}: ${i.message}` };
  }
  // Submission bookkeeping is server-owned: never trust it from the client.
  const stored = await readSitemapConfig();
  const next = { ...parsed.data, indexNow: { ...parsed.data.indexNow, lastSubmittedAt: stored.indexNow.lastSubmittedAt, lastStatus: stored.indexNow.lastStatus } };
  await setSetting(SITEMAP_KEY, next);
  revalidateTag("sitemap", "max");
  await audit(user.id ?? null, "seo.sitemap.update", { type: "StoreSetting", id: SITEMAP_KEY }, { excludePatterns: next.excludePatterns.length, extraUrls: next.extraUrls.length, indexNowKeySet: !!next.indexNow.key });
  revalidatePath("/admin/settings/sitemap");
  return { ok: true, message: "Sitemap settings saved" };
}

export async function regenerateSitemap(): Promise<Result> {
  const user = await guard();
  if (!(await limitBy("sitemap-regen", user.id ?? "anon", 20, 60))) return { ok: false, error: "Too many requests. Wait a moment." };
  for (const t of ["sitemap", "products", "collections", "blog", "pages"]) revalidateTag(t, "max");
  const plan = await computeSitemapPlan();
  await audit(user.id ?? null, "seo.sitemap.regenerate", undefined, { urls: plan.entries.length });
  revalidatePath("/admin/settings/sitemap");
  return { ok: true, message: `Regenerated: ${plan.entries.length} URLs${plan.layout.mode === "index" ? ` in ${plan.layout.chunks} files` : ""}` };
}

const INDEXNOW_ENDPOINT = "https://api.indexnow.org/IndexNow"; // fixed host: no user-controlled fetch target (no SSRF)

/** Submits URLs to IndexNow (Bing, Yandex, Seznam, Naver...). scope: all URLs, or only those modified in the last 7 days. */
export async function submitIndexNow(scope: "all" | "recent"): Promise<Result> {
  const user = await guard();
  if (scope !== "all" && scope !== "recent") return { ok: false, error: "Invalid scope" };
  if (!(await limitBy("indexnow", "global", 6, 3600))) return { ok: false, error: "IndexNow submit limit reached (6 per hour)." };
  const plan = await computeSitemapPlan();
  const key = plan.config.indexNow.key;
  if (!key) return { ok: false, error: "Set an IndexNow key first and save." };
  const base = siteUrl();
  const u = new URL(base);
  if (u.protocol !== "https:" || ["localhost", "127.0.0.1"].includes(u.hostname)) return { ok: false, error: "IndexNow needs a public https site URL (NEXT_PUBLIC_SITE_URL)." };
  const since = Date.now() - 7 * 86_400_000;
  const urls = plan.entries.filter((e) => scope === "all" || (e.lastmod && Date.parse(e.lastmod) >= since)).map((e) => e.loc).slice(0, 10_000);
  if (!urls.length) return { ok: false, error: "No URLs to submit for this scope." };

  let status = "";
  try {
    const res = await fetch(INDEXNOW_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host: u.host, key, keyLocation: `${base}/indexnow.txt`, urlList: urls }),
      signal: AbortSignal.timeout(10_000),
      redirect: "error",
    });
    status = res.ok || res.status === 202 ? `Accepted (HTTP ${res.status})` : `Rejected (HTTP ${res.status})`;
    if (!(res.ok || res.status === 202)) throw new Error(status);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "request failed";
    await setSetting(SITEMAP_KEY, { ...plan.config, indexNow: { ...plan.config.indexNow, lastSubmittedAt: new Date().toISOString(), lastStatus: `Failed: ${msg}`.slice(0, 200) } });
    revalidatePath("/admin/settings/sitemap");
    return { ok: false, error: `IndexNow failed: ${msg}` };
  }
  await setSetting(SITEMAP_KEY, { ...plan.config, indexNow: { ...plan.config.indexNow, lastSubmittedAt: new Date().toISOString(), lastStatus: status } });
  await audit(user.id ?? null, "seo.indexnow.submit", undefined, { urls: urls.length, scope });
  revalidatePath("/admin/settings/sitemap");
  return { ok: true, message: `Submitted ${urls.length} URLs. ${status}` };
}
