// Pure: tolerant parsing of Product.options JSON ([{ name, values[] }], max 3).
export type ProductOption = { name: string; values: string[] };

export function parseOptions(json: unknown, variants: { option1?: string | null; option2?: string | null; option3?: string | null }[] = []): ProductOption[] {
  const out: ProductOption[] = [];
  if (Array.isArray(json)) {
    for (const o of json.slice(0, 3)) {
      if (!o || typeof o !== "object") continue;
      const name = typeof (o as { name?: unknown }).name === "string" ? (o as { name: string }).name.trim().slice(0, 40) : "";
      const rawVals = (o as { values?: unknown }).values;
      const values = Array.isArray(rawVals)
        ? [...new Set(rawVals.filter((v): v is string => typeof v === "string").map((v) => v.trim().slice(0, 80)).filter(Boolean))]
        : [];
      if (name) out.push({ name, values });
    }
  }
  // Fill/derive values from variants so selectors always match purchasable data.
  const keys = ["option1", "option2", "option3"] as const;
  keys.forEach((k, i) => {
    const seen = [...new Set(variants.map((v) => v[k]).filter((x): x is string => !!x))];
    if (!seen.length) return;
    if (!out[i]) out[i] = { name: `Option ${i + 1}`, values: seen };
    else out[i] = { name: out[i].name, values: seen.length ? orderLike(out[i].values, seen) : out[i].values };
  });
  return out.filter(Boolean).filter((o) => o.values.length > 0);
}

/** Keep the admin-defined order, append any extras. */
function orderLike(preferred: string[], actual: string[]): string[] {
  const set = new Set(actual);
  const first = preferred.filter((p) => set.has(p));
  return [...first, ...actual.filter((a) => !first.includes(a))];
}
