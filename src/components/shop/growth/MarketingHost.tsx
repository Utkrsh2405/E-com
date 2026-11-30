import { cacheLife, cacheTag } from "next/cache";
import { settingTag } from "@/lib/settings/store";
import { getMarketingConfig, MARKETING_CONFIG_KEY } from "@/lib/marketing/config";
import MarketingPopups from "./MarketingPopups";

/**
 * Drop-in for the shop layout: <Suspense fallback={null}><MarketingHost /></Suspense>.
 * Config is cached and refreshed instantly when the admin saves (setSetting revalidates the tag).
 * Renders nothing when every surface is disabled.
 */
export default async function MarketingHost() {
  "use cache";
  cacheLife("hours");
  cacheTag(settingTag(MARKETING_CONFIG_KEY));
  const cfg = await getMarketingConfig();
  if (!cfg.popup.enabled && !cfg.freeShippingBar.enabled && !cfg.reminderBar.enabled) return null;
  return <MarketingPopups config={cfg} />;
}
