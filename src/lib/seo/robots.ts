import type { MetadataRoute } from "next";

/** Parse a (validated) robots.txt body into the Next MetadataRoute.Robots shape. */
export function parseRobots(body: string, fallbackSitemap: string): MetadataRoute.Robots {
  type Group = { userAgent: string[]; allow: string[]; disallow: string[]; crawlDelay?: number };
  const groups: Group[] = [];
  const sitemaps: string[] = [];
  let host: string | undefined;
  let cur: Group | null = null;
  let lastWasUA = false;
  for (const raw of body.split("\n")) {
    const line = raw.replace(/#.*$/, "").trim();
    if (!line) continue;
    const idx = line.indexOf(":");
    if (idx < 0) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const val = line.slice(idx + 1).trim();
    if (key === "user-agent") {
      if (!cur || !lastWasUA) {
        cur = { userAgent: [], allow: [], disallow: [] };
        groups.push(cur);
      }
      cur.userAgent.push(val);
      lastWasUA = true;
      continue;
    }
    lastWasUA = false;
    if (key === "sitemap") sitemaps.push(val);
    else if (key === "host") host = val;
    else if (cur && key === "allow") cur.allow.push(val);
    else if (cur && key === "disallow") cur.disallow.push(val);
    else if (cur && key === "crawl-delay") cur.crawlDelay = Number(val);
  }
  return {
    rules: groups.map((g) => ({
      userAgent: g.userAgent.length === 1 ? g.userAgent[0] : g.userAgent,
      ...(g.allow.length ? { allow: g.allow } : {}),
      ...(g.disallow.length ? { disallow: g.disallow } : {}),
      ...(g.crawlDelay !== undefined ? { crawlDelay: g.crawlDelay } : {}),
    })),
    sitemap: sitemaps.length ? sitemaps : fallbackSitemap,
    ...(host ? { host } : {}),
  };
}
