import { normalizeCode } from "./code";
import type {
  AppliedDiscount, DiscountConfig, DiscountRule, DiscountTarget, EvalInput, EvalLine, EvalResult, UsageContext,
} from "./types";

/* ---------------- math helpers ---------------- */

/**
 * Largest-remainder allocation: splits `total` across `weights` proportionally so the parts sum EXACTLY to total.
 * Ties are broken by larger weight then lower index (deterministic). No part exceeds its weight when total <= sum(weights).
 */
export function allocate(total: number, weights: number[]): number[] {
  const n = weights.length;
  const out = new Array<number>(n).fill(0);
  const sum = weights.reduce((a, b) => a + b, 0);
  if (total <= 0 || sum <= 0) return out;
  const t = Math.min(total, sum);
  const T = BigInt(t);
  const S = BigInt(sum);
  const rem: { i: number; r: bigint }[] = [];
  let given = 0;
  for (let i = 0; i < n; i++) {
    const prod = T * BigInt(weights[i]);
    out[i] = Number(prod / S);
    given += out[i];
    rem.push({ i, r: prod % S });
  }
  rem.sort((a, b) => (a.r === b.r ? weights[b.i] - weights[a.i] || a.i - b.i : a.r > b.r ? -1 : 1));
  for (let k = 0; given < t && k < n; k++, given++) out[rem[k].i] += 1;
  return out;
}

const clampInt = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.trunc(n)));
const pctOf = (base: number, bp: number) => Math.round((base * bp) / 10000);

/* ---------------- rule classification ---------------- */

export function targetOf(r: DiscountRule): DiscountTarget {
  if (r.type === "FREE_SHIPPING") return "shipping";
  if (r.type === "BUY_X_GET_Y") return "lines";
  return r.scope === "ALL" ? "order" : "lines";
}

const RANK: Record<DiscountTarget, number> = { lines: 0, order: 1, shipping: 2 };

export function isTiered(r: DiscountRule): boolean {
  return Array.isArray(r.config?.tiers) && r.config!.tiers!.length > 0;
}

export function effectiveValueBp(r: DiscountRule, eligibleSubtotal: number): number {
  if (!isTiered(r)) return r.valueBp;
  let best: number | null = null;
  let bestMin = -1;
  for (const t of r.config!.tiers!) {
    if (t.minSubtotalPaise <= eligibleSubtotal && t.minSubtotalPaise > bestMin) {
      best = t.valueBp;
      bestMin = t.minSubtotalPaise;
    }
  }
  return best ?? r.valueBp;
}

export function eligibleLineIndexes(r: DiscountRule, lines: EvalLine[]): number[] {
  const idx: number[] = [];
  lines.forEach((l, i) => {
    if (r.scope === "ALL" || r.type === "FREE_SHIPPING") idx.push(i);
    else if (r.scope === "PRODUCTS" && r.productIds.includes(l.productId)) idx.push(i);
    else if (r.scope === "COLLECTIONS" && l.collectionIds.some((c) => r.collectionIds.includes(c))) idx.push(i);
  });
  return idx;
}

const lineTotal = (l: EvalLine) => l.unitPaise * l.quantity;

function bxgyConfig(c: DiscountConfig | null): { buy: number; get: number; pct: number } | null {
  const buy = Math.trunc(c?.buyQty ?? 0);
  const get = Math.trunc(c?.getQty ?? 0);
  const pct = c?.getPercentBp ?? 10000;
  if (buy < 1 || get < 1 || pct < 1 || pct > 10000) return null;
  return { buy, get, pct };
}

/* ---------------- eligibility ---------------- */

/** Returns a customer-facing rejection reason, or null when the rule may apply. */
export function checkEligibility(r: DiscountRule, input: EvalInput, usage: UsageContext, now: Date): string | null {
  if (!r.isActive) return "This discount is not active";
  if (r.startsAt && r.startsAt > now) return "This discount is not active yet";
  if (r.endsAt && r.endsAt <= now) return "This discount has expired";
  if (r.usageLimit != null && r.usedCount >= r.usageLimit) return "This discount has reached its usage limit";
  if (r.countries.length) {
    const c = (input.country ?? "").toUpperCase();
    if (!c || !r.countries.map((x) => x.toUpperCase()).includes(c)) return "Not available in your country";
  }
  const email = (input.customerEmail ?? "").trim().toLowerCase();
  if (r.customerEmails.length && (!email || !r.customerEmails.map((e) => e.toLowerCase()).includes(email))) {
    return "This discount is not available for your account";
  }
  if (r.customerTags.length) {
    const tags = (input.customerTags ?? []).map((t) => t.toLowerCase());
    if (!r.customerTags.some((t) => tags.includes(t.toLowerCase()))) return "This discount is not available for your account";
  }
  if (r.firstOrderOnly && input.isFirstOrder !== true) return "Valid on your first order only";
  if (r.perCustomerLimit != null && email && (usage.customerUsage[r.id] ?? 0) >= r.perCustomerLimit) {
    return "You have already used this discount the maximum number of times";
  }

  const idx = eligibleLineIndexes(r, input.lines);
  const subtotal = idx.reduce((s, i) => s + lineTotal(input.lines[i]), 0);
  const qty = idx.reduce((s, i) => s + input.lines[i].quantity, 0);
  if (r.type !== "FREE_SHIPPING" && idx.length === 0) return "Does not apply to the items in your cart";
  if (r.minSubtotalPaise != null && subtotal < r.minSubtotalPaise) {
    return `Minimum spend of ${(r.minSubtotalPaise / 100).toFixed(2)} not reached`;
  }
  if (r.minQuantity != null && qty < r.minQuantity) return `Add at least ${r.minQuantity} qualifying items`;
  if (r.type === "BUY_X_GET_Y") {
    const c = bxgyConfig(r.config);
    if (!c) return "This offer is misconfigured";
    if (qty < c.buy + c.get) return `Add ${c.buy + c.get - qty} more qualifying item(s) to get this offer`;
  }
  if (r.type === "FREE_SHIPPING" && input.shippingPaise <= 0) return "There is no shipping charge to discount";
  if (isTiered(r) && effectiveValueBp(r, subtotal) <= 0) return "Spend more to unlock this discount";
  return null;
}

/* ---------------- amount computation ---------------- */

type Computed = { amount: number; perLine: number[] };

/** Amount for one rule against the REMAINING (already discounted) line totals. */
function compute(r: DiscountRule, lines: EvalLine[], remaining: number[], shippingRemaining: number): Computed {
  const zero = { amount: 0, perLine: new Array<number>(lines.length).fill(0) };
  const cap = (n: number, base: number) => Math.max(0, Math.min(n, base, r.maxDiscountPaise ?? Infinity));

  if (r.type === "FREE_SHIPPING") {
    return { amount: cap(shippingRemaining, shippingRemaining), perLine: zero.perLine };
  }
  const idx = eligibleLineIndexes(r, lines);
  const base = idx.reduce((s, i) => s + remaining[i], 0);
  if (base <= 0) return zero;
  const origSubtotal = idx.reduce((s, i) => s + lineTotal(lines[i]), 0);
  const spread = (amount: number): Computed => {
    const parts = allocate(amount, idx.map((i) => remaining[i]));
    const perLine = new Array<number>(lines.length).fill(0);
    idx.forEach((li, k) => (perLine[li] = parts[k]));
    return { amount, perLine };
  };

  if (r.type === "PERCENTAGE") {
    const bp = clampInt(effectiveValueBp(r, origSubtotal), 0, 10000);
    return spread(cap(pctOf(base, bp), base));
  }
  if (r.type === "FIXED_AMOUNT") {
    const value = Math.max(0, effectiveValueBp(r, origSubtotal));
    const qty = idx.reduce((s, i) => s + lines[i].quantity, 0);
    const raw = r.config?.perItem ? value * qty : value;
    return spread(cap(raw, base));
  }
  // BUY_X_GET_Y: cheapest eligible units are the discounted ones
  const c = bxgyConfig(r.config);
  if (!c) return zero;
  const totalUnits = idx.reduce((s, i) => s + lines[i].quantity, 0);
  const groups = Math.floor(totalUnits / (c.buy + c.get));
  let free = groups * c.get;
  if (free <= 0) return zero;
  const order = [...idx].sort((a, b) => {
    const ua = remaining[a] / lines[a].quantity;
    const ub = remaining[b] / lines[b].quantity;
    return ua - ub || a - b;
  });
  const perLine = new Array<number>(lines.length).fill(0);
  let amount = 0;
  for (const li of order) {
    if (free <= 0) break;
    const k = Math.min(free, lines[li].quantity);
    free -= k;
    const share = Math.floor((remaining[li] * k) / lines[li].quantity);
    const d = pctOf(share, c.pct);
    perLine[li] = d;
    amount += d;
  }
  const cappedAmount = cap(amount, base);
  if (cappedAmount < amount) {
    // proportional shrink of per-line parts to honour the cap exactly
    const parts = allocate(cappedAmount, perLine);
    return { amount: cappedAmount, perLine: parts };
  }
  return { amount, perLine };
}

/* ---------------- stacking ---------------- */

const flagFor = (r: DiscountRule, cat: DiscountTarget) =>
  cat === "order" ? r.combinesWithOrder : cat === "lines" ? r.combinesWithProduct : r.combinesWithShip;

/** Two discounts may stack only if each allows the other's category (and its own, when the categories match). */
export function canCombine(a: DiscountRule, b: DiscountRule): boolean {
  return flagFor(a, targetOf(b)) && flagFor(b, targetOf(a));
}

type Sim = { applied: AppliedDiscount[]; lineAmounts: number[]; shipping: number; total: number };

function simulate(rules: DiscountRule[], lines: EvalLine[], shippingPaise: number): Sim {
  const ordered = [...rules].sort((a, b) => RANK[targetOf(a)] - RANK[targetOf(b)]);
  const remaining = lines.map(lineTotal);
  const lineAmounts = new Array<number>(lines.length).fill(0);
  let shipRem = Math.max(0, shippingPaise);
  let shipping = 0;
  const applied: AppliedDiscount[] = [];
  for (const r of ordered) {
    const c = compute(r, lines, remaining, shipRem);
    if (c.amount <= 0) continue;
    const target = targetOf(r);
    if (target === "shipping") {
      shipRem -= c.amount;
      shipping += c.amount;
    } else {
      c.perLine.forEach((v, i) => {
        remaining[i] -= v;
        lineAmounts[i] += v;
      });
    }
    applied.push({ discountId: r.id, code: r.code, title: r.title, type: r.type, amountPaise: c.amount, target });
  }
  const total = lineAmounts.reduce((a, b) => a + b, 0) + shipping;
  return { applied, lineAmounts, shipping, total };
}

const MAX_EXHAUSTIVE = 12;

/** Deterministically picks the best-value combination of mutually compatible discounts. */
export function bestCombination(cands: { rule: DiscountRule; standalone: number }[], lines: EvalLine[], shippingPaise: number): Sim {
  const sorted = [...cands].sort((a, b) => b.standalone - a.standalone || (a.rule.id < b.rule.id ? -1 : 1)).slice(0, MAX_EXHAUSTIVE);
  const n = sorted.length;
  let best: Sim = { applied: [], lineAmounts: lines.map(() => 0), shipping: 0, total: 0 };
  let bestKey = "";
  for (let mask = 1; mask < 1 << n; mask++) {
    const pick: DiscountRule[] = [];
    for (let i = 0; i < n; i++) if (mask & (1 << i)) pick.push(sorted[i].rule);
    let ok = true;
    for (let i = 0; ok && i < pick.length; i++) for (let j = i + 1; ok && j < pick.length; j++) ok = canCombine(pick[i], pick[j]);
    if (!ok) continue;
    const sim = simulate(pick, lines, shippingPaise);
    const key = sim.applied.map((a) => a.discountId).sort().join(",");
    const better =
      sim.total > best.total ||
      (sim.total === best.total && sim.total > 0 && (sim.applied.length < best.applied.length || (sim.applied.length === best.applied.length && key < bestKey)));
    if (better) {
      best = sim;
      bestKey = key;
    }
  }
  return best;
}

/* ---------------- public pure entry ---------------- */

export function evaluateRules(rules: DiscountRule[], input: EvalInput, usage: UsageContext = { customerUsage: {} }): EvalResult {
  const now = input.now ?? new Date();
  const typed = [...new Set(input.codes.map(normalizeCode).filter(Boolean))];
  const rejected: { code: string; reason: string }[] = [];
  const cands: { rule: DiscountRule; standalone: number }[] = [];
  const seen = new Set<string>();

  const consider = (r: DiscountRule, label: string | null) => {
    if (seen.has(r.id)) return;
    seen.add(r.id);
    const why = checkEligibility(r, input, usage, now);
    if (why) {
      if (label) rejected.push({ code: label, reason: why });
      return;
    }
    const remaining = input.lines.map(lineTotal);
    const c = compute(r, input.lines, remaining, input.shippingPaise);
    if (c.amount <= 0) {
      if (label) rejected.push({ code: label, reason: "This discount does not apply to your cart" });
      return;
    }
    cands.push({ rule: r, standalone: c.amount });
  };

  for (const code of typed) {
    const r = rules.find((x) => x.method === "CODE" && x.code === code);
    if (!r) rejected.push({ code, reason: "Invalid discount code" });
    else consider(r, code);
  }
  for (const r of rules) if (r.method === "AUTOMATIC") consider(r, null);

  const best = bestCombination(cands, input.lines, input.shippingPaise);
  const chosen = new Set(best.applied.map((a) => a.discountId));
  for (const code of typed) {
    const r = rules.find((x) => x.method === "CODE" && x.code === code);
    if (r && cands.some((c) => c.rule.id === r.id) && !chosen.has(r.id)) {
      rejected.push({ code, reason: "Cannot be combined with the other discounts in your cart" });
    }
  }

  const lineDiscounts: Record<string, number> = {};
  best.lineAmounts.forEach((v, i) => {
    if (v > 0) lineDiscounts[input.lines[i].variantId] = (lineDiscounts[input.lines[i].variantId] ?? 0) + v;
  });
  const orderDiscountPaise = best.lineAmounts.reduce((a, b) => a + b, 0);
  return { applied: best.applied, rejected, orderDiscountPaise, shippingDiscountPaise: best.shipping, lineDiscounts };
}
