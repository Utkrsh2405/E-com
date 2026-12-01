/** Pure option / variant-matrix helpers (client + server). No I/O. */
export const MAX_OPTIONS = 3;
export const MAX_VARIANTS = 100;
export const MAX_OPTION_VALUES = 50;

export type ProductOption = { name: string; values: string[] };
export type OptionSlots = { option1?: string | null; option2?: string | null; option3?: string | null };

const clean = (s: string, max: number) =>
  s.replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

/** Trim/dedupe (case-insensitive) option names and values; drop empty options; cap sizes. */
export function normalizeOptions(options: readonly ProductOption[]): ProductOption[] {
  const out: ProductOption[] = [];
  const names = new Set<string>();
  for (const o of options) {
    const name = clean(String(o.name ?? ""), 30);
    if (!name || names.has(name.toLowerCase())) continue;
    const seen = new Set<string>();
    const values: string[] = [];
    for (const raw of o.values ?? []) {
      const v = clean(String(raw), 40);
      if (!v || seen.has(v.toLowerCase())) continue;
      seen.add(v.toLowerCase());
      values.push(v);
      if (values.length >= MAX_OPTION_VALUES) break;
    }
    if (!values.length) continue;
    names.add(name.toLowerCase());
    out.push({ name, values });
    if (out.length >= MAX_OPTIONS) break;
  }
  return out;
}

export const comboKey = (values: readonly (string | null | undefined)[]) =>
  values.map((v) => (v ?? "").trim().toLowerCase()).join("\u0001");

export const slotsOf = (v: OptionSlots): string[] => [v.option1 ?? "", v.option2 ?? "", v.option3 ?? ""];
export const variantKey = (v: OptionSlots, optionCount = 3) => comboKey(slotsOf(v).slice(0, optionCount));
export const variantTitle = (values: readonly string[]) => values.filter(Boolean).join(" / ");

/** Cartesian product of option values (first option varies slowest). Capped at `limit` combos. */
export function generateCombos(options: readonly ProductOption[], limit = MAX_VARIANTS) {
  const opts = options.filter((o) => o.values.length);
  if (!opts.length) return { combos: [] as string[][], total: 0, truncated: false };
  const total = opts.reduce((n, o) => n * o.values.length, 1);
  let combos: string[][] = [[]];
  for (const o of opts) {
    const next: string[][] = [];
    for (const c of combos) for (const v of o.values) next.push([...c, v]);
    combos = next;
  }
  return { combos: combos.slice(0, limit), total, truncated: total > limit };
}

export type MergeResult<T> = { variants: T[]; added: number; dropped: T[]; truncated: boolean };

/**
 * Re-derive the variant list after options changed, keeping existing variants (and their ids, prices, stock...)
 * whose option values still match. Matching is by option NAME (case-insensitive) so adding/removing/reordering
 * options keeps data; an old variant with no overlapping option (e.g. the default variant) is adopted by the first
 * unclaimed combo. `excluded` combo keys (combos the admin deliberately removed) are not re-added.
 */
export function mergeVariants<T extends OptionSlots>(
  oldVariants: readonly T[],
  oldOptions: readonly ProductOption[],
  newOptions: readonly ProductOption[],
  make: (values: string[], index: number) => T,
  excluded: ReadonlySet<string> = new Set(),
  limit = MAX_VARIANTS,
): MergeResult<T> {
  if (!newOptions.length) {
    const first = oldVariants[0];
    const kept = first ? { ...first, option1: null, option2: null, option3: null } : make([], 0);
    return { variants: [kept as T], added: first ? 0 : 1, dropped: oldVariants.slice(1) as T[], truncated: false };
  }
  const { combos, truncated } = generateCombos(newOptions, limit);
  const oldIdx = new Map(oldOptions.map((o, i) => [o.name.toLowerCase(), i]));
  const newIdx = newOptions.map((o) => oldIdx.get(o.name.toLowerCase()));
  const claimed = new Set<number>();
  const result: T[] = [];
  let added = 0;
  combos.forEach((combo, ci) => {
    const key = comboKey(combo);
    const found = oldVariants.findIndex((ov, oi) => {
      if (claimed.has(oi)) return false;
      const slots = slotsOf(ov);
      return combo.every((val, k) => {
        const oi2 = newIdx[k];
        if (oi2 === undefined) return true; // brand-new option: any old variant may be adopted
        return (slots[oi2] ?? "").trim().toLowerCase() === val.toLowerCase();
      });
    });
    const slotPatch = { option1: combo[0] ?? null, option2: combo[1] ?? null, option3: combo[2] ?? null };
    if (found >= 0) {
      claimed.add(found);
      result.push({ ...oldVariants[found], ...slotPatch });
    } else if (!excluded.has(key)) {
      result.push({ ...make(combo, ci), ...slotPatch });
      added++;
    }
  });
  const dropped = oldVariants.filter((_, i) => !claimed.has(i)) as T[];
  return { variants: result, added, dropped, truncated };
}

/** Combos defined by options that are not currently present as variants (removed or not yet added). */
export function missingCombos(variants: readonly OptionSlots[], options: readonly ProductOption[]): string[][] {
  const have = new Set(variants.map((v) => variantKey(v, options.length)));
  return generateCombos(options, 500).combos.filter((c) => !have.has(comboKey(c)));
}

/** Server-side consistency check: values belong to options, combos unique. Returns error message or null. */
export function validateVariantOptions(options: readonly ProductOption[], variants: readonly OptionSlots[]): string | null {
  if (variants.length > MAX_VARIANTS) return `A product can have at most ${MAX_VARIANTS} variants`;
  if (!variants.length) return "At least one variant required";
  if (!options.length) {
    if (variants.length > 1) return "Multiple variants require at least one option";
    const s = slotsOf(variants[0]);
    if (s.some((x) => x.trim())) return "Variant has a value for an undefined option";
    return null;
  }
  const seen = new Set<string>();
  for (const v of variants) {
    const slots = slotsOf(v);
    for (let i = 0; i < 3; i++) {
      const val = (slots[i] ?? "").trim();
      if (i >= options.length) {
        if (val) return "Variant has a value for an undefined option";
        continue;
      }
      if (!val) return `Variant is missing a value for "${options[i].name}"`;
      if (!options[i].values.some((x) => x.toLowerCase() === val.toLowerCase()))
        return `"${val}" is not a value of option "${options[i].name}"`;
    }
    const k = variantKey(v, options.length);
    if (seen.has(k)) return `Duplicate variant combination: ${variantTitle(slots.slice(0, options.length))}`;
    seen.add(k);
  }
  return null;
}

export const SIZE_PRESETS: Record<string, string[]> = {
  "XS - XXL": ["XS", "S", "M", "L", "XL", "XXL"],
  "S - XL": ["S", "M", "L", "XL"],
  "Numeric 28-38": ["28", "30", "32", "34", "36", "38"],
  "Shoe UK 6-11": ["6", "7", "8", "9", "10", "11"],
  "One size": ["One size"],
};
export const COLOR_PRESETS: Record<string, string[]> = {
  Basics: ["Black", "White", "Grey", "Navy", "Red"],
  "Earth tones": ["Beige", "Brown", "Olive", "Rust", "Cream"],
  Brights: ["Red", "Blue", "Green", "Yellow", "Pink", "Purple"],
};

/** Percentage adjust of a minor-unit amount, rounded, never negative. */
export function adjustMinor(minor: number, pct: number): number {
  if (!Number.isFinite(minor) || !Number.isFinite(pct)) return minor;
  return Math.max(0, Math.round(minor * (1 + pct / 100)));
}
