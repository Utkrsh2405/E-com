// Pure tax engine (no DB, no I/O). All money is integer minor units; rates are basis points (1800 = 18%).
//
// Rule precedence per line, most specific first:
//   state+hsn  >  state  >  country+hsn  >  country  >  '*'
// (a productType match and a longer hsnPrefix break ties inside a tier, then lowest `position`).
// Exactly ONE rule applies per line (rules do not stack). India: the applied GST rate is split into CGST+SGST for
// intrastate supply (customer state == store origin state) and charged as IGST for interstate / unknown state.
// Rounding: tax is rounded per line (half up), then summed. Inclusive: tax = gross - round(gross/(1+r)).
// Shipping is taxed at the highest rate among the cart lines (GST composite-supply convention), or the
// country-level rule when the cart is empty; opt out with shippingTaxable:false.

export type TaxRuleRec = {
  id?: string;
  name: string;
  country: string; // ISO2 or "*"
  state: string | null;
  rateBp: number;
  inclusive: boolean;
  hsnPrefix: string | null;
  productType: string | null;
  isActive: boolean;
  position: number;
};

export type TaxLineInput = { unitPaise: number; quantity: number; hsnCode?: string | null; productType?: string | null };

export type TaxInput = {
  lines: TaxLineInput[];
  shippingPaise: number;
  country: string;
  state?: string | null;
  /** Overrides the matched rule's own inclusive flag (storefront price mode). Omit to follow each rule. */
  pricesIncludeTax?: boolean;
  shippingTaxable?: boolean;
};

export type TaxBreakdownRow = { name: string; ratePct: number; amountPaise: number };
export type TaxResult = { taxPaise: number; totalExTax: number; breakdown: TaxBreakdownRow[] };

export const norm = (s: string | null | undefined) =>
  (s ?? "").toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, " ").trim();

/** Match score of a rule for a line, or -1 when the rule does not apply. Higher wins. */
export function ruleScore(
  rule: TaxRuleRec,
  ctx: { country: string; state?: string | null },
  line: { hsnCode?: string | null; productType?: string | null },
): number {
  if (!rule.isActive) return -1;
  const wildcard = rule.country === "*";
  if (!wildcard && rule.country.toUpperCase() !== ctx.country.toUpperCase()) return -1;
  const hasState = !!rule.state && !wildcard;
  if (hasState && norm(rule.state) !== norm(ctx.state)) return -1;
  const hsn = rule.hsnPrefix?.trim() ?? "";
  if (hsn && !(line.hsnCode ?? "").startsWith(hsn)) return -1;
  if (rule.productType && norm(rule.productType) !== norm(line.productType)) return -1;
  const level = hasState ? (hsn ? 5 : 4) : wildcard ? 1 : hsn ? 3 : 2;
  return level * 1000 + hsn.length * 10 + (rule.productType ? 5 : 0);
}

export function pickRule(
  rules: TaxRuleRec[],
  ctx: { country: string; state?: string | null },
  line: { hsnCode?: string | null; productType?: string | null },
): TaxRuleRec | null {
  let best: { r: TaxRuleRec; s: number } | null = null;
  for (const r of rules) {
    const s = ruleScore(r, ctx, line);
    if (s < 0) continue;
    if (!best || s > best.s || (s === best.s && r.position < best.r.position)) best = { r, s };
  }
  return best?.r ?? null;
}

/** Tax and net for a gross amount. Inclusive extracts; exclusive adds. */
export function taxOn(grossPaise: number, rateBp: number, inclusive: boolean): { tax: number; net: number } {
  if (grossPaise <= 0 || rateBp <= 0) return { tax: 0, net: Math.max(0, grossPaise) };
  if (inclusive) {
    const net = Math.round((grossPaise * 10000) / (10000 + rateBp));
    return { tax: grossPaise - net, net };
  }
  return { tax: Math.round((grossPaise * rateBp) / 10000), net: grossPaise };
}

export function isIntrastate(originState: string | null | undefined, customerState: string | null | undefined): boolean {
  const o = norm(originState);
  return !!o && o === norm(customerState);
}

export function computeTax(input: TaxInput, rules: TaxRuleRec[], originState: string | null): TaxResult {
  const ctx = { country: input.country, state: input.state };
  const acc = new Map<string, TaxBreakdownRow>();
  let taxTotal = 0;
  let netTotal = 0;

  const bump = (name: string, ratePct: number, amount: number) => {
    if (amount === 0) return;
    const k = `${name}|${ratePct}`;
    const row = acc.get(k);
    if (row) row.amountPaise += amount;
    else acc.set(k, { name, ratePct, amountPaise: amount });
  };

  const apply = (gross: number, rule: TaxRuleRec | null) => {
    if (!rule) {
      netTotal += Math.max(0, gross);
      return;
    }
    const inclusive = input.pricesIncludeTax ?? rule.inclusive;
    const { tax, net } = taxOn(gross, rule.rateBp, inclusive);
    netTotal += net;
    taxTotal += tax;
    if (tax === 0) return;
    if (input.country.toUpperCase() === "IN") {
      if (isIntrastate(originState, input.state)) {
        const cgst = Math.floor(tax / 2);
        bump("CGST", rule.rateBp / 200, cgst);
        bump("SGST", rule.rateBp / 200, tax - cgst);
      } else {
        bump("IGST", rule.rateBp / 100, tax);
      }
    } else {
      bump(rule.name, rule.rateBp / 100, tax);
    }
  };

  let topRule: TaxRuleRec | null = null;
  for (const l of input.lines) {
    const qty = Math.max(0, Math.trunc(l.quantity));
    const gross = Math.max(0, Math.trunc(l.unitPaise)) * qty;
    const rule = pickRule(rules, ctx, l);
    if (rule && (!topRule || rule.rateBp > topRule.rateBp)) topRule = rule;
    apply(gross, rule);
  }

  const ship = Math.max(0, Math.trunc(input.shippingPaise));
  if (ship > 0) {
    if (input.shippingTaxable === false) netTotal += ship;
    else apply(ship, topRule ?? (input.lines.length === 0 ? pickRule(rules, ctx, {}) : null));
  }

  return { taxPaise: taxTotal, totalExTax: netTotal, breakdown: [...acc.values()] };
}
