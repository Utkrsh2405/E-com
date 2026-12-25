import type { MetadataRoute } from "next";
import { getRobotsBody } from "@/lib/seo/data";
import { parseRobots } from "@/lib/seo/robots";
import { DEFAULT_ROBOTS_BODY, siteUrl } from "@/lib/seo/schema";

// Private pages that must never be crawled, regardless of the editable robots.txt body.
const PRIVATE_PATHS = ["/admin", "/admin-login", "/login", "/signup", "/account", "/setup", "/template-preview"];

function withPrivatePaths(r: MetadataRoute.Robots): MetadataRoute.Robots {
  const rules = (Array.isArray(r.rules) ? r.rules : [r.rules]).map((rule) => {
    const userAgent = rule.userAgent ?? "*";
    const ua = Array.isArray(userAgent) ? userAgent : [userAgent];
    if (!ua.includes("*")) return { ...rule, userAgent };
    const dis = rule.disallow === undefined ? [] : Array.isArray(rule.disallow) ? rule.disallow : [rule.disallow];
    return { ...rule, userAgent, disallow: [...new Set([...dis, ...PRIVATE_PATHS])] };
  });
  return { ...r, rules };
}

export default async function robots(): Promise<MetadataRoute.Robots> {
  const fallback = `${siteUrl()}/sitemap.xml`;
  try {
    return withPrivatePaths(parseRobots(await getRobotsBody(), fallback));
  } catch {
    return withPrivatePaths(parseRobots(DEFAULT_ROBOTS_BODY, fallback));
  }
}
