import Link from "next/link";
import { Suspense } from "react";
import { CountrySwitcher, type CountryOption } from "@/components/shop/market/CountrySwitcher";
import { withTiming } from "@/lib/perf";
import { getMenu } from "@/lib/navigation/data";
import { withoutDefaultCart } from "@/lib/navigation/schema";
import { getAnnouncementConfig } from "@/lib/site/announcement-data";
import { getHeaderConfig } from "@/lib/site/config";
import { SiteAnnouncementBar } from "./AnnouncementBarServer";
import { CartLink } from "./CartLink";
import { HeaderView, type HeaderSlots } from "./HeaderView";
import { SearchIcon, UserIcon } from "./icons";

const iconBtn = "inline-flex h-10 w-10 items-center justify-center rounded-lg transition-colors hover:bg-current/8";

/**
 * Fallback search control. The storefront's <SearchBox/> (src/components/shop/search/SearchBox) is not present in this
 * build, so this plain GET form to /search is used; swap it in here when that component lands.
 */
function SearchFallback() {
  return (
    <>
      <form action="/search" role="search" className="hidden @3xl:block">
        <label className="sr-only" htmlFor="hdr-search">
          Search
        </label>
        <input
          id="hdr-search"
          name="q"
          type="search"
          maxLength={100}
          placeholder="Search"
          className="h-9 w-44 rounded-lg border border-border-strong bg-transparent px-3 text-sm transition-[width] focus:w-56 focus-visible:outline-2 focus-visible:outline-offset-1"
        />
      </form>
      <Link href="/search" aria-label="Search" className={`${iconBtn} @3xl:hidden`}>
        <SearchIcon />
      </Link>
    </>
  );
}

/** Runtime market detection reads cookies/headers, so it lives in its own Suspense-wrapped async component. */
async function loadCountryOptions(): Promise<{ current: CountryOption; options: CountryOption[] } | null> {
  try {
    const { getActiveMarkets, getRequestMarket, COUNTRIES, flagEmoji } = await import("@/lib/markets");
    const [{ country }, markets] = await Promise.all([getRequestMarket(), getActiveMarkets()]);
    const byIso = new Map(COUNTRIES.map((c) => [c.iso2, c]));
    const options: CountryOption[] = [];
    const seen = new Set<string>();
    for (const m of markets) {
      for (const iso of m.countries) {
        if (seen.has(iso)) continue;
        seen.add(iso);
        options.push({ iso2: iso, name: byIso.get(iso)?.name ?? iso, flag: flagEmoji(iso), currency: m.currency });
      }
    }
    if (options.length < 2) return null; // nothing to switch between
    return { current: options.find((o) => o.iso2 === country) ?? options[0], options };
  } catch {
    return null;
  }
}

async function HeaderCountry() {
  const data = await loadCountryOptions();
  return data ? <CountrySwitcher current={data.current} options={data.options} /> : null;
}

/** Storefront header: published design config (cached by tag) + the 'header' navigation menu. */
export async function SiteHeader() {
  const [headerConfig, items, announcement] = await withTiming("SiteHeader.reads", () => Promise.all([getHeaderConfig(), getMenu("header"), getAnnouncementConfig()]));
  // A saved announcement-config replaces the legacy header strip; with none saved the legacy strip keeps working.
  const config = announcement ? { ...headerConfig, announcement: { ...headerConfig.announcement, enabled: false } } : headerConfig;
  const slots: HeaderSlots = {
    search: config.showSearch ? <SearchFallback /> : null,
    account: config.showAccount ? (
      <Link href="/account" aria-label="Account" className={iconBtn}>
        <UserIcon />
      </Link>
    ) : null,
    cart: config.showCart ? <CartLink /> : null,
    country: config.showCountrySwitcher ? (
      <Suspense fallback={null}>
        <HeaderCountry />
      </Suspense>
    ) : null,
  };
  return (
    <>
      {announcement ? <SiteAnnouncementBar config={announcement} /> : null}
      <HeaderView config={config} items={withoutDefaultCart(items, config.showCart)} slots={slots} />
    </>
  );
}
