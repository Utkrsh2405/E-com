import { COUNTRIES, INDIAN_STATES } from "@/lib/markets/countries";

// Client-safe country/state option lists, normalized defensively from the markets contract
// (COUNTRIES: iso2 + name (+ currency/dial), INDIAN_STATES: names or {name}).

export type CountryOption = { code: string; name: string };

export const COUNTRY_OPTIONS: CountryOption[] = (COUNTRIES as unknown as { iso2: string; name: string }[])
  .map((c) => ({ code: String(c.iso2).toUpperCase(), name: String(c.name) }))
  .sort((a, b) => a.name.localeCompare(b.name));

export const INDIAN_STATE_OPTIONS: string[] = (INDIAN_STATES as unknown as (string | { name: string })[])
  .map((s) => (typeof s === "string" ? s : s.name))
  .sort((a, b) => a.localeCompare(b));

/** Normalizes a state name returned by pincode lookup to the select option (case/spacing tolerant). */
export function matchIndianState(name: string | null | undefined): string | null {
  if (!name) return null;
  const k = name.toLowerCase().replace(/[^a-z]/g, "");
  return INDIAN_STATE_OPTIONS.find((s) => s.toLowerCase().replace(/[^a-z]/g, "") === k) ?? null;
}
