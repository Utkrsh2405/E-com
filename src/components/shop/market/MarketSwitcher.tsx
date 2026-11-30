import { detectRequestMarket, getActiveMarkets } from "@/lib/markets";
import { COUNTRIES, getCountry } from "@/lib/markets/countries";
import { CountrySwitcher, type CountryOption } from "./CountrySwitcher";

/**
 * Server wrapper for the header: resolves the current market + the selectable countries.
 * Reads cookies()/headers(): render it inside <Suspense>. Renders nothing when no markets are configured
 * (single-currency legacy mode) or only one country is available.
 */
export async function MarketSwitcher({ className }: { className?: string }) {
  const [det, markets] = await Promise.all([detectRequestMarket(), getActiveMarkets()]);
  if (det.synthetic) return null;
  const options: CountryOption[] = [];
  for (const m of markets) {
    for (const iso2 of m.countries) {
      const c = getCountry(iso2);
      if (c) options.push({ iso2, name: c.name, flag: c.flag, currency: m.currency });
    }
  }
  if (options.length < 2) return null;
  options.sort((a, b) => a.name.localeCompare(b.name));
  const c = getCountry(det.country) ?? COUNTRIES.find((x) => x.iso2 === "IN")!;
  return <CountrySwitcher className={className} current={{ iso2: det.country, name: c.name, flag: c.flag, currency: det.market.currency }} options={options} />;
}
