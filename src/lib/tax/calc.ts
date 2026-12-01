import { computeTax, type TaxInput, type TaxResult } from "./engine";
import { primeTaxContext } from "./load";
import { getTaxContext } from "./state";

export type { TaxInput, TaxResult, TaxBreakdownRow, TaxRuleRec } from "./engine";

/**
 * Contract entry point (synchronous). Uses the in-process rules snapshot: call `await primeTaxContext()` (or use
 * calculateTaxAsync) earlier in the same request. With no snapshot loaded it returns zero tax rather than guessing.
 */
export function calculateTax(
  input: Omit<TaxInput, "pricesIncludeTax"> & { pricesIncludeTax?: boolean },
): TaxResult {
  const c = getTaxContext();
  if (!c) return computeTax(input, [], null);
  return computeTax(input, c.rules, c.originState);
}

/** Convenience: primes (cached 30s) then calculates. Prefer this in route handlers / server actions. */
export async function calculateTaxAsync(input: TaxInput): Promise<TaxResult> {
  const c = await primeTaxContext();
  return computeTax(input, c.rules, c.originState);
}
