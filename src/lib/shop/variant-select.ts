// Pure product-page helpers: variant selection, option availability, stock badges, ETA parsing.

export type PVariant = {
  id: string;
  stock: number;
  backorder?: boolean;
  opts: (string | null)[];
};

const ci = (a: string | null | undefined, b: string | null | undefined) => (a ?? "").toLowerCase() === (b ?? "").toLowerCase();

export const isPurchasable = (v: Pick<PVariant, "stock" | "backorder">, track: boolean) => !track || !!v.backorder || v.stock > 0;

/** selection: one value per option index (null = not chosen). Returns the variant matching ALL chosen values. */
export function findVariant<T extends PVariant>(variants: T[], selection: (string | null)[]): T | null {
  return variants.find((v) => selection.every((s, i) => s === null || ci(v.opts[i], s))) ?? null;
}

/**
 * Is `value` of option `index` selectable given the OTHER current selections? A value is disabled when no
 * purchasable variant carries it together with the other chosen values.
 */
export function optionValueState(
  variants: PVariant[],
  track: boolean,
  index: number,
  value: string,
  selection: (string | null)[],
): { exists: boolean; purchasable: boolean } {
  const probe = selection.map((s, i) => (i === index ? value : s));
  const matching = variants.filter((v) => probe.every((s, i) => s === null || ci(v.opts[i], s)));
  return { exists: matching.length > 0, purchasable: matching.some((v) => isPurchasable(v, track)) };
}

/** Initial selection: the requested variant, else the first purchasable one, else the first. */
export function initialSelection<T extends PVariant>(variants: T[], track: boolean, requestedId?: string | null): T | null {
  return variants.find((v) => v.id === requestedId) ?? variants.find((v) => isPurchasable(v, track)) ?? variants[0] ?? null;
}

export type StockBadge = { kind: "in" | "low" | "out" | "backorder"; text: string };
export const LOW_STOCK_AT = 5;

export function stockBadge(v: Pick<PVariant, "stock" | "backorder">, track: boolean): StockBadge {
  if (!track) return { kind: "in", text: "In stock" };
  if (v.stock > 0) {
    return v.stock <= LOW_STOCK_AT ? { kind: "low", text: `Only ${v.stock} left` } : { kind: "in", text: "In stock" };
  }
  return v.backorder ? { kind: "backorder", text: "Available on backorder" } : { kind: "out", text: "Sold out" };
}

/** Max quantity a shopper may pick (cart caps independently; this is UX only). */
export function maxQty(v: Pick<PVariant, "stock" | "backorder">, track: boolean, cap = 20): number {
  if (!track || v.backorder) return cap;
  return Math.max(1, Math.min(cap, v.stock));
}

export function discountPercent(price: number, compare: number | null | undefined): number {
  if (!compare || compare <= price || price < 0) return 0;
  return Math.round(((compare - price) / compare) * 100);
}

/** "3-5 business days" / "2 days" / "1 to 2 days" -> [min,max] days, else null. */
export function parseEtaDays(text: string | null | undefined): [number, number] | null {
  if (!text) return null;
  const m = /(\d{1,2})\s*(?:-|to|–)\s*(\d{1,2})|(\d{1,2})/.exec(text.toLowerCase());
  if (!m) return null;
  const a = m[1] ? Number(m[1]) : Number(m[3]);
  const b = m[2] ? Number(m[2]) : a;
  if (!/day/.test(text.toLowerCase())) return null;
  return a <= b ? [a, b] : [b, a];
}

/** Adds calendar days, skipping Sundays only for business-day wording. Pure given `from`. */
export function etaDateRange(text: string | null | undefined, from: Date): { from: Date; to: Date } | null {
  const days = parseEtaDays(text);
  if (!days) return null;
  const business = /business|working/i.test(text ?? "");
  const add = (n: number) => {
    const d = new Date(from.getTime());
    let left = n;
    while (left > 0) {
      d.setUTCDate(d.getUTCDate() + 1);
      const dow = d.getUTCDay();
      if (business && (dow === 0 || dow === 6)) continue;
      left--;
    }
    return d;
  };
  return { from: add(days[0]), to: add(days[1]) };
}
