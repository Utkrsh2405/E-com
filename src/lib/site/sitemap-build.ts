import { SITEMAP_URL_LIMIT, type ChangeFreq, type SitemapConfig, type SitemapType } from "./sitemap-config";

/** Pure sitemap building blocks (no I/O): filtering, chunking and XML rendering. */

export type RawEntry = { type: SitemapType; path: string; lastModified: string | null; images?: string[] };
export type SitemapEntry = { loc: string; lastmod: string | null; changefreq: ChangeFreq; priority: number; images: string[] };

/** Iterative wildcard matcher ("*" = any run of characters). O(n*m), no regex, so no ReDoS. */
export function matchesPattern(path: string, pattern: string): boolean {
  let p = 0;
  let s = 0;
  let star = -1;
  let mark = 0;
  while (s < path.length) {
    if (p < pattern.length && pattern[p] === "*") {
      star = p++;
      mark = s;
    } else if (p < pattern.length && pattern[p] === path[s]) {
      p++;
      s++;
    } else if (star >= 0) {
      p = star + 1;
      s = ++mark;
    } else return false;
  }
  while (p < pattern.length && pattern[p] === "*") p++;
  return p === pattern.length;
}

export function isExcluded(path: string, patterns: string[]): boolean {
  const norm = path.length > 1 ? path.replace(/\/+$/, "") : path;
  return patterns.some((pat) => matchesPattern(norm, pat) || matchesPattern(norm + "/", pat));
}

export function escapeXml(s: string): string {
  return s.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c] as string);
}

/** Absolute URL for a path, or the https URL itself when it is on the same origin. Null for other origins. */
export function resolveLoc(base: string, urlOrPath: string): string | null {
  if (urlOrPath.startsWith("/")) return base + urlOrPath;
  try {
    const u = new URL(urlOrPath);
    return u.origin === new URL(base).origin ? u.toString() : null;
  } catch {
    return null;
  }
}

export function buildEntries(raw: RawEntry[], cfg: SitemapConfig, base: string, now = new Date()): { entries: SitemapEntry[]; skipped: { reason: string; count: number }[] } {
  const seen = new Set<string>();
  const entries: SitemapEntry[] = [];
  let excluded = 0;
  let duplicates = 0;
  let foreign = 0;
  const lastmodOf = (iso: string | null) => (cfg.lastModSource === "none" ? null : cfg.lastModSource === "now" ? now.toISOString() : iso);

  const push = (loc: string, lastmod: string | null, changefreq: ChangeFreq, priority: number, images: string[]) => {
    if (seen.has(loc)) {
      duplicates++;
      return;
    }
    seen.add(loc);
    entries.push({ loc, lastmod, changefreq, priority, images });
  };

  for (const r of raw) {
    if (!cfg.include[r.type]) continue;
    if (isExcluded(r.path, cfg.excludePatterns)) {
      excluded++;
      continue;
    }
    push(base + r.path, lastmodOf(r.lastModified), cfg.changefreq[r.type], cfg.priority[r.type], cfg.imageSitemap ? (r.images ?? []).slice(0, 10) : []);
  }
  for (const x of cfg.extraUrls) {
    const loc = resolveLoc(base, x.url);
    if (!loc) {
      foreign++;
      continue;
    }
    let path = x.url.startsWith("/") ? x.url : new URL(x.url).pathname;
    path = path.length > 1 ? path.replace(/\/+$/, "") : path;
    if (isExcluded(path, cfg.excludePatterns)) {
      excluded++;
      continue;
    }
    push(loc, lastmodOf(null), x.changefreq, x.priority, []);
  }
  const skipped = [
    { reason: "excluded by pattern", count: excluded },
    { reason: "duplicate URL", count: duplicates },
    { reason: "extra URL on another host", count: foreign },
  ].filter((s) => s.count > 0);
  return { entries, skipped };
}

export function chunk<T>(items: T[], size: number): T[][] {
  const n = Math.max(1, size);
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += n) out.push(items.slice(i, i + n));
  return out;
}

const HEAD = '<?xml version="1.0" encoding="UTF-8"?>\n';

export function renderUrlset(entries: SitemapEntry[], withImages: boolean): string {
  const ns = 'xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"' + (withImages ? ' xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"' : "");
  const body = entries
    .map((e) => {
      const parts = [`<loc>${escapeXml(e.loc)}</loc>`];
      if (e.lastmod) parts.push(`<lastmod>${escapeXml(e.lastmod)}</lastmod>`);
      parts.push(`<changefreq>${e.changefreq}</changefreq>`, `<priority>${e.priority.toFixed(1)}</priority>`);
      if (withImages) for (const img of e.images) parts.push(`<image:image><image:loc>${escapeXml(img)}</image:loc></image:image>`);
      return `  <url>${parts.join("")}</url>`;
    })
    .join("\n");
  return `${HEAD}<urlset ${ns}>\n${body}\n</urlset>\n`;
}

export function renderIndex(locs: { loc: string; lastmod: string | null }[]): string {
  const body = locs.map((l) => `  <sitemap><loc>${escapeXml(l.loc)}</loc>${l.lastmod ? `<lastmod>${escapeXml(l.lastmod)}</lastmod>` : ""}</sitemap>`).join("\n");
  return `${HEAD}<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</sitemapindex>\n`;
}

export type SitemapLayout = { mode: "single" | "index"; chunks: number; total: number; overLimit: boolean };
export function layoutFor(total: number, splitSize: number): SitemapLayout {
  const chunks = Math.max(1, Math.ceil(total / Math.max(1, splitSize)));
  return { mode: total > splitSize ? "index" : "single", chunks, total, overLimit: total > SITEMAP_URL_LIMIT && splitSize > SITEMAP_URL_LIMIT };
}

/** Warnings shown in the admin validation panel. */
export function validateEntries(entries: SitemapEntry[], splitSize: number): string[] {
  const out: string[] = [];
  if (entries.length === 0) out.push("The sitemap has no URLs.");
  if (splitSize > SITEMAP_URL_LIMIT) out.push(`Split size exceeds the ${SITEMAP_URL_LIMIT} URL protocol limit.`);
  if (entries.length > SITEMAP_URL_LIMIT) out.push(`More than ${SITEMAP_URL_LIMIT} URLs: a sitemap index with split files is served automatically.`);
  const bad = entries.filter((e) => e.loc.length > 2048).length;
  if (bad) out.push(`${bad} URL(s) exceed 2048 characters and will be rejected by search engines.`);
  return out;
}
