import { cacheLife, cacheTag } from "next/cache";
import { getSetting, settingTag } from "@/lib/settings/store";
import {
  CHECKOUT_CONFIG_KEY,
  DEFAULT_CHECKOUT_CONFIG,
  DEFAULT_STORE_PROFILE,
  STORE_PROFILE_KEY,
  parseCheckoutConfig,
  parseStoreProfile,
  type CheckoutConfig,
  type StoreProfile,
} from "./schema";

export type { CheckoutConfig, StoreProfile } from "./schema";
export { DEFAULT_CHECKOUT_CONFIG, DEFAULT_STORE_PROFILE } from "./schema";

/**
 * Cached readers. Tagged with settingTag(key) so saving the setting (setSetting) refreshes them immediately.
 * Safe to call from storefront and admin server code. Contains no secrets.
 */
export async function getStoreProfile(): Promise<StoreProfile> {
  "use cache";
  cacheLife("hours");
  cacheTag(settingTag(STORE_PROFILE_KEY));
  return getSetting(STORE_PROFILE_KEY, parseStoreProfile, DEFAULT_STORE_PROFILE);
}

/**
 * Checkout configuration (stored under 'checkout-config'):
 *  guestCheckout, requirePhone, orderNote, lowStockThreshold, returnWindowDays, codMaxPaise (null = no cap, 0 = COD off).
 */
export async function getCheckoutConfig(): Promise<CheckoutConfig> {
  "use cache";
  cacheLife("hours");
  cacheTag(settingTag(CHECKOUT_CONFIG_KEY));
  return getSetting(CHECKOUT_CONFIG_KEY, parseCheckoutConfig, DEFAULT_CHECKOUT_CONFIG);
}
