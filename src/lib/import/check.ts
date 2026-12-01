import { countIssues } from "./group";
import type { CheckedProduct, ImportOptions, ImportSummary, Issue, Lookups, ProductDraft } from "./types";

/** DB-dependent validation (pure given `lookups`). Mutates nothing; returns a fresh issues list per product. */
export function checkProduct(draft: ProductDraft, lk: Lookups, opts: ImportOptions): CheckedProduct {
  const issues: Issue[] = draft.issues.slice();
  const add = (line: number, level: Issue["level"], code: string, message: string) => issues.push({ line, handle: draft.handle, level, code, message });

  // 1) find the existing product: by Handle, then by PID, then by any variant SKU
  let existingId: string | null = null;
  let existingSlug: string | null = null;
  const bySlug = lk.productsBySlug.get(draft.handle);
  if (bySlug) {
    existingId = bySlug.id;
    existingSlug = draft.handle;
  } else if (draft.pid && lk.productsByPid.has(draft.pid)) {
    const p = lk.productsByPid.get(draft.pid)!;
    existingId = p.id;
    existingSlug = p.slug;
  } else {
    const owners = new Map<string, string>();
    for (const v of draft.variants) {
      const o = v.sku ? lk.skuOwner.get(v.sku.toLowerCase()) : undefined;
      if (o) owners.set(o.productId, o.slug);
    }
    if (owners.size === 1) [[existingId, existingSlug]] = [...owners.entries()];
    else if (owners.size > 1) add(draft.firstLine, "error", "sku-multiple-products", `SKUs in this product belong to ${owners.size} different existing products`);
  }

  let action: CheckedProduct["action"] = existingId ? "update" : "create";
  if (existingId && opts.mode === "skip") {
    action = "skip";
    add(draft.firstLine, "warning", "exists-skipped", `Product already exists (${existingSlug}); skipped`);
  } else if (existingId && opts.mode === "create") {
    add(draft.firstLine, "error", "exists", `Product already exists (${existingSlug}) and mode is "create only"`);
  }

  // The title is only mandatory for new products.
  const effective = action === "create" ? issues : issues.filter((i) => i.code !== "missing-title");

  if (action !== "skip") {
    for (const v of draft.variants) {
      if (v.sku) {
        const o = lk.skuOwner.get(v.sku.toLowerCase());
        if (o && o.productId !== existingId) effective.push({ line: v.line, handle: draft.handle, level: "error", code: "duplicate-sku-in-db", message: `SKU "${v.sku}" is already used by product "${o.slug}"` });
      }
      const knownVariant = !!v.sku && lk.skuOwner.get(v.sku.toLowerCase())?.productId === existingId;
      if (v.pricePaise == null && !knownVariant) effective.push({ line: v.line, handle: draft.handle, level: "error", code: "missing-price", message: "Missing price for a new variant" });
      if (!v.sku && !opts.autoIds) effective.push({ line: v.line, handle: draft.handle, level: "error", code: "missing-sku", message: "Missing SKU (auto-generation is off)" });
      else if (!v.sku) effective.push({ line: v.line, handle: draft.handle, level: "warning", code: "sku-generated", message: "SKU will be auto-generated" });
    }
    if (draft.pid) {
      const owner = lk.pidOwner.get(draft.pid);
      if (owner && owner !== existingSlug) effective.push({ line: draft.firstLine, handle: draft.handle, level: "error", code: "duplicate-pid", message: `PID "${draft.pid}" is already used by "${owner}"` });
    }
    for (const mk of new Set(draft.variants.flatMap((v) => Object.keys(v.marketPrices)))) {
      if (!lk.marketCurrency.has(mk)) effective.push({ line: draft.firstLine, handle: draft.handle, level: "warning", code: "unknown-market", message: `Unknown market "${mk}"` });
    }
  }

  const collectionIds: string[] = [];
  const missingCollections: string[] = [];
  if (action !== "skip") {
    for (const key of draft.collections) {
      const id = lk.collections.get(key.toLowerCase()) ?? lk.collections.get(key.toLowerCase().replace(/\s+/g, "-"));
      if (id) collectionIds.push(id);
      else {
        missingCollections.push(key);
        effective.push({
          line: draft.firstLine,
          handle: draft.handle,
          level: "warning",
          code: "unknown-collection",
          message: opts.createCollections ? `Collection "${key}" will be created` : `Unknown collection "${key}"; not assigned (enable "create missing collections" to add it)`,
        });
      }
    }
  }

  const blocked = effective.some((i) => i.level === "error");
  return { draft: { ...draft, issues: effective }, action, existingId, blocked, collectionIds, missingCollections };
}

export function summarize(checked: CheckedProduct[], fileIssues: Issue[] = []): ImportSummary {
  const all = [...fileIssues, ...checked.flatMap((c) => c.draft.issues)];
  const { errors, warnings } = countIssues(all);
  const missing = new Set<string>();
  for (const c of checked) for (const m of c.missingCollections) missing.add(m);
  return {
    products: checked.length,
    variants: checked.reduce((n, c) => n + c.draft.variants.length, 0),
    toCreate: checked.filter((c) => !c.blocked && c.action === "create").length,
    toUpdate: checked.filter((c) => !c.blocked && c.action === "update").length,
    skipped: checked.filter((c) => !c.blocked && c.action === "skip").length,
    blocked: checked.filter((c) => c.blocked).length,
    errors,
    warnings,
    images: checked.reduce((n, c) => n + c.draft.images.length, 0),
    missingCollections: [...missing],
  };
}

/** Error report rows (for CSV download): line, handle, level, code, message. */
export function issuesToRows(issues: Issue[]): (string | number)[][] {
  const sorted = issues.slice().sort((a, b) => a.line - b.line || (a.level === b.level ? 0 : a.level === "error" ? -1 : 1));
  return [["Line", "Handle", "Level", "Code", "Message"], ...sorted.map((i) => [i.line, i.handle, i.level, i.code, i.message])];
}
