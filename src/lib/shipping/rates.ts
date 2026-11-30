import { db } from "@/lib/db";
import { computeShippingOptions, type RateType, type ShippingOption, type ShippingQuery, type ZoneRec } from "./match";
import { lookupState } from "./pincode";

export type { ShippingOption, ShippingQuery } from "./match";

export async function loadZones(): Promise<ZoneRec[]> {
  const zones = await db.shippingZone.findMany({
    orderBy: { position: "asc" },
    include: { rates: { orderBy: { position: "asc" } } },
  });
  return zones.map((z) => ({ ...z, rates: z.rates.map((r) => ({ ...r, type: r.type as RateType })) }));
}

/**
 * Storefront/checkout entry point. Server-side only: subtotal and weight MUST come from DB-priced cart lines.
 * If `state` is missing for India it is inferred from the 6-digit pincode.
 */
export async function getShippingOptions(input: ShippingQuery): Promise<ShippingOption[]> {
  const country = input.country.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(country)) return [];
  let state = input.state ?? null;
  if (!state && country === "IN" && input.postalCode) state = lookupState(input.postalCode);
  const zones = await loadZones();
  return computeShippingOptions(zones, {
    ...input,
    country,
    state,
    subtotalPaise: Math.max(0, Math.trunc(input.subtotalPaise)),
    weightGrams: Math.max(0, Math.trunc(input.weightGrams)),
  });
}
