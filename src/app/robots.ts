import type { MetadataRoute } from "next";
import { getRobotsBody } from "@/lib/seo/data";
import { parseRobots } from "@/lib/seo/robots";
import { DEFAULT_ROBOTS_BODY, siteUrl } from "@/lib/seo/schema";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const fallback = `${siteUrl()}/sitemap.xml`;
  try {
    return parseRobots(await getRobotsBody(), fallback);
  } catch {
    return parseRobots(DEFAULT_ROBOTS_BODY, fallback);
  }
}
