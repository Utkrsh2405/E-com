// Pure shipping matching logic (no DB). Boundary rules, documented once here:
//  - Weight and subtotal bands are half-open: min is INCLUSIVE, max is EXCLUSIVE ([min, max)), so adjacent bands
//    0-500 and 500-1000 never both match 500.
//  - "Free over X" is INCLUSIVE: subtotal >= X ships free.
//  - Zone specificity: state-level zone (3) > country zone (2) > rest-of-world "*" (1). Ties go to lowest position.

export type RateType = "FLAT" | "WEIGHT_BASED" | "PRICE_BASED" | "FREE" | "PICKUP";

export type RateRec = {
  id: string;
  name: string;
  type: RateType;
  pricePaise: number;
  currency: string | null;
  minWeightGrams: number | null;
  maxWeightGrams: number | null;
  minSubtotalPaise: number | null;
  maxSubtotalPaise: number | null;
  freeOverPaise: number | null;
  etaMinDays: number | null;
  etaMaxDays: number | null;
  codAvailable: boolean;
  codFeePaise: number;
  isActive: boolean;
  position: number;
};

export type ZoneRec = {
  id: string;
  name: string;
  countries: string[];
  states: string[];
  isActive: boolean;
  position: number;
  rates: RateRec[];
};

export type ShippingQuery = {
  country: string;
  state?: string | null;
  postalCode?: string | null;
  subtotalPaise: number;
  weightGrams: number;
  currency: string;
  cod?: boolean;
};

export type ShippingOption = {
  rateId: string;
  name: string;
  pricePaise: number;
  free: boolean;
  etaText: string | null;
  codAvailable: boolean;
  codFeePaise: number;
  currency: string;
  type: RateType;
  zoneId: string;
  zoneName: string;
};

export const REST_OF_WORLD = "*";

/** Case/punctuation-insensitive state key ("Jammu & Kashmir" == "jammu and kashmir"). */
export function normState(s: string | null | undefined): string {
  return (s ?? "").toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, " ").trim();
}

/** 0 = no match, 1 = rest of world, 2 = country, 3 = state-specific. */
export function zoneTier(zone: Pick<ZoneRec, "countries" | "states">, country: string, state?: string | null): 0 | 1 | 2 | 3 {
  const c = country.toUpperCase();
  if (zone.countries.some((x) => x.toUpperCase() === c)) {
    if (zone.states.length === 0) return 2;
    const want = normState(state);
    return want && zone.states.some((s) => normState(s) === want) ? 3 : 0;
  }
  if (zone.countries.includes(REST_OF_WORLD)) return 1;
  return 0;
}

export function rateInBands(r: RateRec, subtotalPaise: number, weightGrams: number): boolean {
  if (r.minWeightGrams != null && weightGrams < r.minWeightGrams) return false;
  if (r.maxWeightGrams != null && weightGrams >= r.maxWeightGrams) return false;
  if (r.minSubtotalPaise != null && subtotalPaise < r.minSubtotalPaise) return false;
  if (r.maxSubtotalPaise != null && subtotalPaise >= r.maxSubtotalPaise) return false;
  return true;
}

/** Most specific active zone that has at least one active rate (a misconfigured empty zone never blocks checkout). */
export function pickZone(zones: ZoneRec[], country: string, state?: string | null): ZoneRec | null {
  let best: { z: ZoneRec; tier: number } | null = null;
  for (const z of zones) {
    if (!z.isActive || !z.rates.some((r) => r.isActive)) continue;
    const tier = zoneTier(z, country, state);
    if (tier === 0) continue;
    if (!best || tier > best.tier || (tier === best.tier && z.position < best.z.position)) best = { z, tier };
  }
  return best?.z ?? null;
}

export function etaText(min: number | null, max: number | null): string | null {
  if (min == null && max == null) return null;
  if (min != null && max != null) return min === max ? `${min} day${min === 1 ? "" : "s"}` : `${min}-${max} days`;
  if (max != null) return `Up to ${max} days`;
  return `From ${min} days`;
}

export function computeShippingOptions(zones: ZoneRec[], q: ShippingQuery): ShippingOption[] {
  const zone = pickZone(zones, q.country, q.state);
  if (!zone) return [];
  const out: { o: ShippingOption; pos: number; eta: number }[] = [];
  for (const r of zone.rates) {
    if (!r.isActive || !rateInBands(r, q.subtotalPaise, q.weightGrams)) continue;
    const overFree = r.freeOverPaise != null && q.subtotalPaise >= r.freeOverPaise;
    // A FREE rate with a threshold is only offered once the threshold is met.
    if (r.type === "FREE" && r.freeOverPaise != null && !overFree) continue;
    if (q.cod && !r.codAvailable) continue;
    const price = r.type === "FREE" || overFree ? 0 : Math.max(0, r.pricePaise);
    out.push({
      o: {
        rateId: r.id,
        name: r.name,
        pricePaise: price,
        free: price === 0,
        etaText: etaText(r.etaMinDays, r.etaMaxDays) ?? (r.type === "PICKUP" ? "Ready for pickup" : null),
        codAvailable: r.codAvailable,
        codFeePaise: r.codAvailable ? Math.max(0, r.codFeePaise) : 0,
        currency: r.currency ?? q.currency,
        type: r.type,
        zoneId: zone.id,
        zoneName: zone.name,
      },
      pos: r.position,
      eta: r.etaMinDays ?? Number.MAX_SAFE_INTEGER,
    });
  }
  out.sort((a, b) => a.o.pricePaise - b.o.pricePaise || a.eta - b.eta || a.pos - b.pos);
  return out.map((x) => x.o);
}
