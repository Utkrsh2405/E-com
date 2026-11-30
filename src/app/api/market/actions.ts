"use server";

import { cookies, headers } from "next/headers";
import { z } from "zod";
import { clientIp, limitBy } from "@/lib/rate-limit";
import { getMarketByCountry } from "@/lib/markets";
import { MARKET_BANNER_COOKIE, MARKET_COOKIE } from "@/lib/markets/detect";

export type MarketActionResult = { ok: true; currency: string; country: string } | { ok: false; error: string };

const countrySchema = z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/);
const YEAR = 60 * 60 * 24 * 365;

/** Public Server Action used by the country switcher. The country must belong to an ACTIVE market. */
export async function setMarketCountry(input: unknown): Promise<MarketActionResult> {
  const parsed = countrySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid country" };
  const h = await headers();
  if (!(await limitBy("market-switch", clientIp(h), 30, 60))) return { ok: false, error: "Too many changes. Try again shortly." };
  const market = await getMarketByCountry(parsed.data);
  if (!market) return { ok: false, error: "We do not ship to that country yet." };
  const jar = await cookies();
  jar.set(MARKET_COOKIE, parsed.data, { path: "/", maxAge: YEAR, sameSite: "lax", secure: process.env.NODE_ENV === "production", httpOnly: true });
  jar.set(MARKET_BANNER_COOKIE, "1", { path: "/", maxAge: YEAR, sameSite: "lax", secure: process.env.NODE_ENV === "production", httpOnly: true });
  return { ok: true, currency: market.currency, country: parsed.data };
}

/** Hides the 'Shipping to ...' suggestion banner (keeps the auto-detected market). */
export async function dismissMarketBanner(): Promise<void> {
  const h = await headers();
  if (!(await limitBy("market-banner", clientIp(h), 60, 60))) return;
  const jar = await cookies();
  jar.set(MARKET_BANNER_COOKIE, "1", { path: "/", maxAge: YEAR, sameSite: "lax", secure: process.env.NODE_ENV === "production", httpOnly: true });
}
