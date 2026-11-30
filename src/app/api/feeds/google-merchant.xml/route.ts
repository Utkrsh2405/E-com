import { checkFeedToken, streamFeed, feedConfig } from "@/lib/feeds/stream";
import { xmlHeader, xmlItem, XML_FOOTER } from "@/lib/feeds/format";

export async function GET(req: Request) {
  const denied = checkFeedToken(req);
  if (denied) return denied;
  const { siteUrl, brand } = feedConfig();
  return streamFeed({
    contentType: "application/xml; charset=utf-8",
    header: xmlHeader({ title: brand, link: siteUrl, description: `${brand} product feed` }),
    footer: XML_FOOTER,
    serialize: xmlItem,
  });
}
