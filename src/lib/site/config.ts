import { cacheLife, cacheTag } from "next/cache";
import { getSetting, settingTag } from "@/lib/settings/store";
import { emptyEnvelope, parseEnvelope, type Envelope } from "./envelope";
import { DEFAULT_FOOTER, FOOTER_KEY, parseFooterConfig, type FooterConfig } from "./footer-schema";
import { DEFAULT_HEADER, HEADER_KEY, parseHeaderConfig, type HeaderConfig } from "./header-schema";

/** Uncached envelopes for the admin designer (always fresh). */
export const readHeaderEnvelope = (): Promise<Envelope<HeaderConfig>> =>
  getSetting(HEADER_KEY, (v) => parseEnvelope(v, parseHeaderConfig), emptyEnvelope<HeaderConfig>());
export const readFooterEnvelope = (): Promise<Envelope<FooterConfig>> =>
  getSetting(FOOTER_KEY, (v) => parseEnvelope(v, parseFooterConfig), emptyEnvelope<FooterConfig>());

/** Storefront readers: published config only, cached under the setting tag (revalidated by setSetting). */
export async function getHeaderConfig(): Promise<HeaderConfig> {
  "use cache";
  cacheTag(settingTag(HEADER_KEY), "navigation");
  cacheLife("hours");
  return (await readHeaderEnvelope()).published ?? DEFAULT_HEADER;
}

export async function getFooterConfig(): Promise<FooterConfig> {
  "use cache";
  cacheTag(settingTag(FOOTER_KEY), "navigation");
  cacheLife("hours");
  return (await readFooterEnvelope()).published ?? DEFAULT_FOOTER;
}
