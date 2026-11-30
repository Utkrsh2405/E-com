import { getMenu } from "@/lib/navigation/data";
import { getFooterConfig } from "@/lib/site/config";
import { FooterView } from "./FooterView";

/** Storefront footer: published design config (cached by tag) + navigation menus. Falls back to the plain menu footer. */
export async function SiteFooter() {
  const config = await getFooterConfig();
  const needsHeader = config.columns.some((c) => c.type === "menu" && c.source === "header");
  const [footer, header] = await Promise.all([getMenu("footer"), needsHeader ? getMenu("header") : Promise.resolve([])]);
  return <FooterView config={config} menus={{ footer, header }} />;
}
