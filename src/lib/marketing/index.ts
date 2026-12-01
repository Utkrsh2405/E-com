// Public surface of the marketing area (the checkout agent imports getCrossSell from "@/lib/marketing").
export { getCrossSell, getCrossSellRules } from "./crosssell";
export { getMarketingConfig, DEFAULT_MARKETING_CONFIG, MARKETING_CONFIG_KEY } from "./config";
export type { MarketingConfig } from "./config";
export { listSubscribers, subscribeEmail } from "./subscribers";
