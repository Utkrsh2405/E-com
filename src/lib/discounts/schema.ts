import { z } from "zod";
import { CODE_RE, normalizeCode } from "./code";
import type { DiscountConfig, DiscountMethodName, DiscountScopeName, DiscountTypeName } from "./types";

/** Money helpers (kept local so this module stays DB-free and testable). */
export function rupeesToPaise(input: string): number | null {
  const s = input.trim();
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}
export const paiseToRupeesStr = (p: number) => (p / 100).toFixed(2).replace(/\.00$/, "");
/** "12.5" -> 1250 basis points. Null when outside 0.01-100 or more than 2 decimals. */
export function percentToBp(input: string): number | null {
  const s = input.trim();
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(s)) return null;
  const bp = Math.round(Number(s) * 100);
  return bp >= 1 && bp <= 10000 ? bp : null;
}
export const bpToPercentStr = (bp: number) => (bp / 100).toFixed(2).replace(/\.?0+$/, "");

export type DiscountFormValues = {
  title: string;
  method: DiscountMethodName;
  code: string;
  type: DiscountTypeName;
  /** PERCENTAGE: percent (e.g. "10"); FIXED_AMOUNT: rupees (e.g. "150") */
  value: string;
  scope: DiscountScopeName;
  productIds: string[];
  collectionIds: string[];
  minSubtotal: string;
  minQuantity: string;
  maxDiscount: string;
  usageLimit: string;
  perCustomerLimit: string;
  customerEmails: string;
  customerTags: string;
  countries: string;
  firstOrderOnly: boolean;
  combinesWithOrder: boolean;
  combinesWithProduct: boolean;
  combinesWithShip: boolean;
  buyQty: string;
  getQty: string;
  getPercent: string;
  tiers: { min: string; value: string }[];
  perItem: boolean;
  /** ISO strings (empty = unset) */
  startsAt: string;
  endsAt: string;
  isActive: boolean;
};

export const emptyValues = (): DiscountFormValues => ({
  title: "", method: "CODE", code: "", type: "PERCENTAGE", value: "10", scope: "ALL", productIds: [], collectionIds: [],
  minSubtotal: "", minQuantity: "", maxDiscount: "", usageLimit: "", perCustomerLimit: "", customerEmails: "",
  customerTags: "", countries: "", firstOrderOnly: false, combinesWithOrder: false, combinesWithProduct: false,
  combinesWithShip: true, buyQty: "2", getQty: "1", getPercent: "100", tiers: [], perItem: false, startsAt: "", endsAt: "",
  isActive: true,
});

const idList = z.array(z.string().regex(/^[A-Za-z0-9_-]{8,40}$/)).max(500).default([]);
const s = (max: number) => z.string().max(max).default("");

export const payloadSchema = z.object({
  title: s(120), method: z.enum(["CODE", "AUTOMATIC"]), code: s(60),
  type: z.enum(["PERCENTAGE", "FIXED_AMOUNT", "FREE_SHIPPING", "BUY_X_GET_Y"]), value: s(20),
  scope: z.enum(["ALL", "PRODUCTS", "COLLECTIONS"]), productIds: idList, collectionIds: idList,
  minSubtotal: s(20), minQuantity: s(10), maxDiscount: s(20), usageLimit: s(10), perCustomerLimit: s(10),
  customerEmails: s(30000), customerTags: s(2000), countries: s(2000),
  firstOrderOnly: z.boolean().default(false), combinesWithOrder: z.boolean().default(false),
  combinesWithProduct: z.boolean().default(false), combinesWithShip: z.boolean().default(true),
  buyQty: s(6), getQty: s(6), getPercent: s(8),
  tiers: z.array(z.object({ min: s(20), value: s(20) })).max(10).default([]),
  perItem: z.boolean().default(false), startsAt: s(40), endsAt: s(40), isActive: z.boolean().default(true),
});

export type DiscountData = {
  title: string; method: DiscountMethodName; code: string | null; type: DiscountTypeName; valueBp: number;
  scope: DiscountScopeName; productIds: string[]; collectionIds: string[]; minSubtotalPaise: number | null;
  minQuantity: number | null; maxDiscountPaise: number | null; usageLimit: number | null; perCustomerLimit: number | null;
  customerEmails: string[]; customerTags: string[]; countries: string[]; firstOrderOnly: boolean;
  combinesWithOrder: boolean; combinesWithProduct: boolean; combinesWithShip: boolean; config: DiscountConfig | null;
  startsAt: Date | null; endsAt: Date | null; isActive: boolean;
};

export type ParseResult = { ok: true; data: DiscountData } | { ok: false; errors: Record<string, string> };

const posInt = (v: string, max = 1_000_000_000): number | null | "bad" => {
  if (!v.trim()) return null;
  return /^\d{1,10}$/.test(v.trim()) && Number(v) >= 1 && Number(v) <= max ? Number(v) : "bad";
};
const EMAIL = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/;
const splitList = (v: string) => v.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean);

/** Validates the wizard payload. `batch` skips the single-code requirement (codes are generated). */
export function parseDiscountValues(raw: unknown, opts: { batch?: boolean } = {}): ParseResult {
  const z1 = payloadSchema.safeParse(raw);
  if (!z1.success) return { ok: false, errors: { _: "Invalid form data" } };
  const v = z1.data;
  const errors: Record<string, string> = {};
  const title = v.title.trim();
  if (!title) errors.title = "Give the discount a name";

  const method = opts.batch ? "CODE" : v.method;
  let code: string | null = null;
  if (method === "CODE" && !opts.batch) {
    code = normalizeCode(v.code);
    if (!CODE_RE.test(code)) errors.code = "3-40 characters: A-Z, 0-9, - or _ (must start with a letter or number)";
  }

  let valueBp = 0;
  let config: DiscountConfig | null = null;
  const tiers: { minSubtotalPaise: number; valueBp: number }[] = [];
  if (v.type === "PERCENTAGE" || v.type === "FIXED_AMOUNT") {
    const toVal = (x: string) => (v.type === "PERCENTAGE" ? percentToBp(x) : rupeesToPaise(x));
    for (const [i, t] of v.tiers.entries()) {
      const min = rupeesToPaise(t.min);
      const val = toVal(t.value);
      if (min === null || val === null || val < 1) errors[`tiers.${i}`] = "Enter a valid minimum spend and value";
      else tiers.push({ minSubtotalPaise: min, valueBp: val });
    }
    if (new Set(tiers.map((t) => t.minSubtotalPaise)).size !== tiers.length) errors.tiers = "Each tier needs a different minimum spend";
    const base = toVal(v.value);
    if (!tiers.length) {
      if (base === null || base < 1) errors.value = v.type === "PERCENTAGE" ? "Enter a percentage between 0.01 and 100" : "Enter an amount greater than 0";
      else valueBp = base;
    } else if (base !== null && base >= 1) valueBp = base;
    config = {};
    if (tiers.length) config.tiers = tiers.sort((a, b) => a.minSubtotalPaise - b.minSubtotalPaise);
    if (v.type === "FIXED_AMOUNT" && v.perItem && v.scope !== "ALL") config.perItem = true;
  } else if (v.type === "BUY_X_GET_Y") {
    const buy = posInt(v.buyQty, 1000);
    const get = posInt(v.getQty, 1000);
    const pct = percentToBp(v.getPercent || "100");
    if (buy === null || buy === "bad") errors.buyQty = "Enter a whole number of 1 or more";
    if (get === null || get === "bad") errors.getQty = "Enter a whole number of 1 or more";
    if (pct === null) errors.getPercent = "Enter a percentage between 0.01 and 100";
    if (typeof buy === "number" && typeof get === "number" && pct !== null) config = { buyQty: buy, getQty: get, getPercentBp: pct };
  }

  const scope = v.type === "FREE_SHIPPING" ? "ALL" : v.scope;
  if (scope === "PRODUCTS" && !v.productIds.length) errors.productIds = "Pick at least one product";
  if (scope === "COLLECTIONS" && !v.collectionIds.length) errors.collectionIds = "Pick at least one collection";

  const money = (key: string, x: string): number | null => {
    if (!x.trim()) return null;
    const p = rupeesToPaise(x);
    if (p === null || p < 1) {
      errors[key] = "Enter a valid amount";
      return null;
    }
    return p;
  };
  const minSubtotalPaise = money("minSubtotal", v.minSubtotal);
  const maxDiscountPaise = money("maxDiscount", v.maxDiscount);
  const int = (key: string, x: string) => {
    const r = posInt(x);
    if (r === "bad") {
      errors[key] = "Enter a whole number of 1 or more";
      return null;
    }
    return r;
  };
  const minQuantity = int("minQuantity", v.minQuantity);
  const usageLimit = int("usageLimit", v.usageLimit);
  const perCustomerLimit = int("perCustomerLimit", v.perCustomerLimit);

  const customerEmails = [...new Set(splitList(v.customerEmails).map((e) => e.toLowerCase()))];
  if (customerEmails.length > 500) errors.customerEmails = "At most 500 emails";
  else if (customerEmails.some((e) => !EMAIL.test(e))) errors.customerEmails = "One or more email addresses look invalid";
  const customerTags = [...new Set(v.customerTags.split(",").map((t) => t.trim()).filter(Boolean))];
  if (customerTags.length > 50 || customerTags.some((t) => t.length > 40)) errors.customerTags = "Up to 50 tags, 40 characters each";
  const countries = [...new Set(splitList(v.countries).map((c) => c.toUpperCase()))];
  if (countries.some((c) => !/^[A-Z]{2}$/.test(c)) || countries.length > 250) errors.countries = "Use 2-letter country codes, e.g. IN, US";

  const date = (key: string, x: string) => {
    if (!x.trim()) return null;
    const d = new Date(x);
    if (Number.isNaN(d.getTime()) || d.getFullYear() < 2000 || d.getFullYear() > 2100) {
      errors[key] = "Invalid date";
      return null;
    }
    return d;
  };
  const startsAt = date("startsAt", v.startsAt);
  const endsAt = date("endsAt", v.endsAt);
  if (startsAt && endsAt && endsAt <= startsAt) errors.endsAt = "End must be after the start";

  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    data: {
      title, method, code, type: v.type, valueBp, scope,
      productIds: scope === "PRODUCTS" ? v.productIds : [], collectionIds: scope === "COLLECTIONS" ? v.collectionIds : [],
      minSubtotalPaise, minQuantity, maxDiscountPaise, usageLimit, perCustomerLimit, customerEmails, customerTags, countries,
      firstOrderOnly: v.firstOrderOnly, combinesWithOrder: v.combinesWithOrder, combinesWithProduct: v.combinesWithProduct,
      combinesWithShip: v.combinesWithShip, config: config && Object.keys(config).length ? config : null,
      startsAt, endsAt, isActive: v.isActive,
    },
  };
}

/** DB row -> wizard values (for editing / duplicating). */
export function valuesFromRow(d: {
  title: string; method: DiscountMethodName; code: string | null; type: DiscountTypeName; valueBp: number;
  scope: DiscountScopeName; productIds: string[]; collectionIds: string[]; minSubtotalPaise: number | null;
  minQuantity: number | null; maxDiscountPaise: number | null; usageLimit: number | null; perCustomerLimit: number | null;
  customerEmails: string[]; customerTags: string[]; countries: string[]; firstOrderOnly: boolean;
  combinesWithOrder: boolean; combinesWithProduct: boolean; combinesWithShip: boolean; config: unknown;
  startsAt: Date | null; endsAt: Date | null; isActive: boolean;
}): DiscountFormValues {
  const c = (d.config && typeof d.config === "object" && !Array.isArray(d.config) ? d.config : {}) as DiscountConfig;
  const val = (n: number) => (d.type === "PERCENTAGE" ? bpToPercentStr(n) : paiseToRupeesStr(n));
  return {
    title: d.title, method: d.method, code: d.code ?? "", type: d.type,
    value: d.valueBp ? val(d.valueBp) : "", scope: d.scope, productIds: d.productIds, collectionIds: d.collectionIds,
    minSubtotal: d.minSubtotalPaise != null ? paiseToRupeesStr(d.minSubtotalPaise) : "",
    minQuantity: d.minQuantity?.toString() ?? "", maxDiscount: d.maxDiscountPaise != null ? paiseToRupeesStr(d.maxDiscountPaise) : "",
    usageLimit: d.usageLimit?.toString() ?? "", perCustomerLimit: d.perCustomerLimit?.toString() ?? "",
    customerEmails: d.customerEmails.join("\n"), customerTags: d.customerTags.join(", "), countries: d.countries.join(", "),
    firstOrderOnly: d.firstOrderOnly, combinesWithOrder: d.combinesWithOrder, combinesWithProduct: d.combinesWithProduct,
    combinesWithShip: d.combinesWithShip, buyQty: String(c.buyQty ?? 2), getQty: String(c.getQty ?? 1),
    getPercent: bpToPercentStr(c.getPercentBp ?? 10000),
    tiers: (c.tiers ?? []).map((t) => ({ min: paiseToRupeesStr(t.minSubtotalPaise), value: val(t.valueBp) })),
    perItem: !!c.perItem, startsAt: d.startsAt?.toISOString() ?? "", endsAt: d.endsAt?.toISOString() ?? "", isActive: d.isActive,
  };
}

/* ---------------- status + plain-English summary ---------------- */

export type DiscountStatus = "active" | "scheduled" | "expired" | "used_up" | "inactive";

export function discountStatus(
  d: { isActive: boolean; startsAt: Date | null; endsAt: Date | null; usageLimit: number | null; usedCount: number },
  now = new Date(),
): DiscountStatus {
  if (!d.isActive) return "inactive";
  if (d.usageLimit != null && d.usedCount >= d.usageLimit) return "used_up";
  if (d.endsAt && d.endsAt <= now) return "expired";
  if (d.startsAt && d.startsAt > now) return "scheduled";
  return "active";
}

const money = (p: number) => `₹${(p / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

/** Live, human-readable explanation of what the discount does. Tolerates incomplete input. */
export function describeDiscount(v: DiscountFormValues, opts: { batch?: boolean } = {}): string[] {
  const out: string[] = [];
  const pct = percentToBp(v.value);
  const rup = rupeesToPaise(v.value);
  const where =
    v.scope === "PRODUCTS" ? `${v.productIds.length || "selected"} product(s)` :
    v.scope === "COLLECTIONS" ? `${v.collectionIds.length || "selected"} collection(s)` : "the whole order";
  const tiered = v.tiers.filter((t) => rupeesToPaise(t.min) !== null);
  if (v.type === "PERCENTAGE" || v.type === "FIXED_AMOUNT") {
    if (tiered.length) {
      out.push(`Tiered ${v.type === "PERCENTAGE" ? "percentage" : "amount"} off ${where}: ` + tiered
        .map((t) => `${v.type === "PERCENTAGE" ? `${t.value}%` : money(rupeesToPaise(t.value) ?? 0)} from ${money(rupeesToPaise(t.min)!)}`).join(", ") + ".");
    } else if (v.type === "PERCENTAGE") out.push(`${pct ? bpToPercentStr(pct) : "?"}% off ${where}.`);
    else out.push(`${rup ? money(rup) : "?"} off ${where}${v.perItem && v.scope !== "ALL" ? " per item" : ""}.`);
  } else if (v.type === "FREE_SHIPPING") out.push("Free shipping.");
  else {
    const g = percentToBp(v.getPercent || "100");
    out.push(`Buy ${v.buyQty || "?"}, get ${v.getQty || "?"} ${g === 10000 || !g ? "free" : `at ${bpToPercentStr(g)}% off`} on ${where === "the whole order" ? "any items" : where} (cheapest items are discounted).`);
  }
  const m = rupeesToPaise(v.maxDiscount);
  if (m) out.push(`Capped at ${money(m)} off.`);
  const ms = rupeesToPaise(v.minSubtotal);
  if (ms) out.push(`Requires a minimum spend of ${money(ms)}.`);
  if (v.minQuantity) out.push(`Requires at least ${v.minQuantity} qualifying item(s).`);
  out.push(opts.batch ? "A unique code is generated for each customer." : v.method === "AUTOMATIC" ? "Applied automatically at checkout, no code needed." : `Customers enter the code ${normalizeCode(v.code) || "…"} at checkout.`);
  const emails = splitList(v.customerEmails).length;
  if (emails) out.push(`Only for ${emails} specific customer email(s).`);
  if (v.customerTags.trim()) out.push(`Only for customers tagged ${v.customerTags.trim()}.`);
  if (v.firstOrderOnly) out.push("First order only.");
  if (v.countries.trim()) out.push(`Only ships to ${splitList(v.countries).map((c) => c.toUpperCase()).join(", ")}.`);
  if (v.usageLimit) out.push(`${opts.batch ? "Each code" : "Total"} can be used ${v.usageLimit} time(s).`);
  if (v.perCustomerLimit) out.push(`Limited to ${v.perCustomerLimit} use(s) per customer.`);
  if (v.startsAt || v.endsAt) {
    const d = (x: string) => new Date(x).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
    out.push(`${v.startsAt ? `Starts ${d(v.startsAt)}` : "Starts immediately"}${v.endsAt ? `, ends ${d(v.endsAt)}` : ", no end date"}.`);
  } else out.push("Active immediately with no end date.");
  const combos = [v.combinesWithOrder && "order discounts", v.combinesWithProduct && "product discounts", v.combinesWithShip && "shipping discounts"].filter(Boolean);
  out.push(combos.length ? `Can combine with ${combos.join(", ")}.` : "Cannot be combined with other discounts.");
  return out;
}

/* ---------------- presets ---------------- */

export type Preset = { id: string; label: string; description: string; values: Partial<DiscountFormValues> };

export const PRESETS: Preset[] = [
  { id: "first-order", label: "10% off first order", description: "Welcome code, one use per customer.",
    values: { title: "Welcome - 10% off first order", code: "WELCOME10", type: "PERCENTAGE", value: "10", firstOrderOnly: true, perCustomerLimit: "1" } },
  { id: "free-ship", label: "Free shipping over ₹999", description: "Automatic free shipping above a spend.",
    values: { title: "Free shipping over ₹999", method: "AUTOMATIC", type: "FREE_SHIPPING", value: "", minSubtotal: "999", combinesWithOrder: true } },
  { id: "bogo", label: "Buy 1 get 1 free", description: "Cheapest item free, automatic.",
    values: { title: "BOGO", method: "AUTOMATIC", type: "BUY_X_GET_Y", buyQty: "1", getQty: "1", getPercent: "100" } },
  { id: "festival", label: "Festival sale", description: "20% off, capped at ₹1,000, 7 days.",
    values: { title: "Festival sale", code: "FESTIVAL20", type: "PERCENTAGE", value: "20", maxDiscount: "1000" } },
  { id: "tiered", label: "Spend more, save more", description: "5% / 10% / 15% tiers.",
    values: { title: "Spend more, save more", method: "AUTOMATIC", type: "PERCENTAGE", value: "", tiers: [{ min: "1000", value: "5" }, { min: "2500", value: "10" }, { min: "5000", value: "15" }] } },
];
