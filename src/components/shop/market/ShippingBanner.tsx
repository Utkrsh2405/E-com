import { cookies } from "next/headers";
import { detectRequestMarket } from "@/lib/markets";
import { getCountry } from "@/lib/markets/countries";
import { MARKET_BANNER_COOKIE } from "@/lib/markets/detect";
import { ShippingBannerClient } from "./ShippingBannerClient";

/**
 * "Shipping to <country>" suggestion. Shown only when the market was auto-detected (geo / language), the shopper
 * has not confirmed or dismissed it, and it differs from the primary market. Render inside <Suspense>.
 */
export async function ShippingBanner() {
  const [det, jar] = await Promise.all([detectRequestMarket(), cookies()]);
  if (det.synthetic || det.source === "cookie" || det.source === "primary" || det.market.isPrimary) return null;
  if (jar.get(MARKET_BANNER_COOKIE)) return null;
  const c = getCountry(det.country);
  if (!c) return null;
  return <ShippingBannerClient iso2={c.iso2} countryName={c.name} flag={c.flag} currency={det.market.currency} />;
}
