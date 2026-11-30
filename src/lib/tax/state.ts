import type { TaxRuleRec } from "./engine";

// In-process snapshot used by the synchronous calculateTax() contract. Filled by primeTaxContext() (load.ts).
export type TaxContext = { rules: TaxRuleRec[]; originState: string; loadedAt: number };

let ctx: TaxContext | null = null;

export const getTaxContext = () => ctx;
export const setTaxContext = (c: TaxContext | null) => {
  ctx = c;
};
