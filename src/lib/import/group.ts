import type { Mapping, MappingTarget } from "./columns";
import type { ImageDraft, Issue, ProductDraft, VariantDraft } from "./types";
import { htmlToText, normalizeTags, parseBool, parseInteger, parseMoney, parseStatus, slugifyHandle, splitList } from "./values";
import { validateWebhookUrl } from "@/lib/events/ssrf";

export const MAX_VARIANTS_PER_PRODUCT = 100;
export const MAX_IMAGES_PER_PRODUCT = 6;
const HANDLE_RE = /^[a-z0-9][a-z0-9-]{0,79}$/;

type Cells = Partial<Record<MappingTarget, string>>;

/** Applies the mapping to data rows (header row excluded). Line numbers are file lines (header = line 1). */
export function mapRows(dataRows: string[][], mapping: Mapping): { line: number; c: Cells }[] {
  return dataRows.map((r, i) => {
    const c: Cells = {};
    mapping.forEach((t, col) => {
      if (t) c[t] = (r[col] ?? "").trim();
    });
    return { line: i + 2, c };
  });
}

export function isHttpsImageUrl(src: string): boolean {
  const v = validateWebhookUrl(src);
  return v.ok && v.url.protocol === "https:";
}

export type GroupResult = { drafts: ProductDraft[]; fileIssues: Issue[] };

/**
 * Groups rows into products (by Handle) and variants. Pure: no DB. File-level checks (duplicate SKU in file,
 * option mismatches, bad numbers, bad URLs) are reported as issues on each draft.
 */
export function groupRows(
  rows: { line: number; c: Cells }[],
  opts: { marketCurrency?: Map<string, string>; mapping?: Mapping } = {},
): GroupResult {
  const marketCurrency = opts.marketCurrency ?? new Map<string, string>();
  const fileIssues: Issue[] = [];
  const byHandle = new Map<string, ProductDraft>();
  const order: ProductDraft[] = [];
  const seenSku = new Map<string, number>();
  let last: ProductDraft | null = null;

  const marketTargets = (opts.mapping ?? []).filter((t): t is `price:${string}` | `compare:${string}` => /^(price|compare):/.test(t));
  for (const t of new Set(marketTargets.map((x) => x.split(":")[1]))) {
    if (!marketCurrency.has(t)) {
      fileIssues.push({ line: 1, handle: "", level: "warning", code: "unknown-market", message: `Market "${t}" does not exist; its price columns are ignored.` });
    }
  }

  for (const { line, c } of rows) {
    const title = (c.title ?? "").trim();
    const handleRaw = (c.handle ?? "").trim();
    const hasAny = Object.values(c).some((v) => v && v.length);
    if (!hasAny) continue;

    let draft: ProductDraft | undefined;
    let handle = "";
    if (handleRaw) {
      handle = slugifyHandle(handleRaw);
      draft = byHandle.get(handle);
    } else if (title) {
      handle = slugifyHandle(title);
      draft = byHandle.get(handle);
      // A titled row without a handle starts a new product (not a continuation), unless same title repeated.
    } else {
      draft = last ?? undefined; // continuation row (blank handle + blank title)
      if (draft) handle = draft.handle;
    }
    if (!draft) {
      if (!handle || !HANDLE_RE.test(handle)) {
        fileIssues.push({ line, handle: handleRaw, level: "error", code: "bad-handle", message: handle ? `Invalid handle "${handleRaw}"` : "Row has no Handle or Title" });
        continue;
      }
      draft = {
        handle,
        firstLine: line,
        title: "",
        body: null,
        vendor: null,
        type: null,
        tags: null,
        status: null,
        pid: null,
        hsn: null,
        seoTitle: null,
        seoDesc: null,
        collections: [],
        optionNames: [null, null, null],
        variants: [],
        images: [],
        issues: [],
      };
      byHandle.set(handle, draft);
      order.push(draft);
    }
    last = draft;
    const d = draft;
    const issue = (level: Issue["level"], code: string, message: string) => d.issues.push({ line, handle: d.handle, level, code, message });

    // ── product-level fields: first non-empty value wins ──
    if (!d.title && title) d.title = title.slice(0, 200);
    if (d.body == null && c.body) d.body = htmlToText(c.body) || null;
    if (!d.vendor && c.vendor) d.vendor = c.vendor.slice(0, 120);
    if (!d.type && c.type) d.type = c.type.slice(0, 120);
    if (c.tags) d.tags = normalizeTags([...(d.tags ?? []), ...normalizeTags(c.tags)].join(","));
    if (d.status == null) {
      const st = parseStatus(c.status);
      if (st === undefined) issue("error", "bad-status", `Unknown status "${c.status}" (use active, draft or archived)`);
      else if (st) d.status = st;
      else if (c.published) {
        const p = parseBool(c.published);
        if (p === null) issue("warning", "bad-published", `Unrecognised Published value "${c.published}"`);
        else d.status = p ? "ACTIVE" : "DRAFT";
      }
    }
    if (!d.pid && c.pid) {
      if (/^[A-Za-z0-9_-]{1,40}$/.test(c.pid)) d.pid = c.pid;
      else issue("error", "bad-pid", `Invalid PID "${c.pid}" (letters, digits, - and _ only)`);
    }
    if (!d.hsn && c.hsn) {
      if (/^\d{4,8}$/.test(c.hsn)) d.hsn = c.hsn;
      else issue("warning", "bad-hsn", `HSN "${c.hsn}" should be 4 to 8 digits; ignored`);
    }
    if (!d.seoTitle && c.seoTitle) d.seoTitle = c.seoTitle.slice(0, 120);
    if (!d.seoDesc && c.seoDesc) d.seoDesc = c.seoDesc.slice(0, 320);
    if (c.collection) for (const k of splitList(c.collection)) if (!d.collections.some((x) => x.toLowerCase() === k.toLowerCase())) d.collections.push(k);
    for (let i = 0; i < 3; i++) {
      const nm = c[`opt${i + 1}Name` as MappingTarget];
      if (nm && !d.optionNames[i]) d.optionNames[i] = nm.slice(0, 40);
    }

    // ── image row ──
    if (c.imageSrc) {
      const src = c.imageSrc;
      if (!isHttpsImageUrl(src)) issue("warning", "bad-image-url", `Image URL "${src.slice(0, 80)}" is not a valid public https URL; skipped`);
      else if (d.images.some((im) => im.src === src)) {
        /* same image repeated for several variants: ignore silently */
      } else if (d.images.length >= MAX_IMAGES_PER_PRODUCT) issue("warning", "too-many-images", `More than ${MAX_IMAGES_PER_PRODUCT} images; extra ignored`);
      else {
        const pos = parseInteger(c.imagePos);
        d.images.push({ line, src, position: pos != null && pos > 0 ? pos : d.images.length + 1, alt: c.imageAlt ? c.imageAlt.slice(0, 200) : null } satisfies ImageDraft);
      }
    }

    // ── variant row? first row always; later rows only when they carry variant data ──
    const variantKeys: MappingTarget[] = ["sku", "barcode", "price", "compare", "cost", "qty", "weight", "variantImage", "opt1Value", "opt2Value", "opt3Value"];
    const hasVariantData =
      variantKeys.some((k) => c[k]) || Object.keys(c).some((k) => /^(price|compare):/.test(k) && c[k as MappingTarget]);
    if (d.variants.length > 0 && !hasVariantData) continue;

    if (d.variants.length >= MAX_VARIANTS_PER_PRODUCT) {
      issue("error", "too-many-variants", `More than ${MAX_VARIANTS_PER_PRODUCT} variants`);
      continue;
    }

    const price = parseMoney(c.price);
    if (price === undefined) issue("error", "bad-price", `Invalid price "${c.price}"`);
    const compare = parseMoney(c.compare);
    if (compare === undefined) issue("error", "bad-compare", `Invalid compare-at price "${c.compare}"`);
    const cost = parseMoney(c.cost);
    if (cost === undefined) issue("error", "bad-cost", `Invalid cost "${c.cost}"`);
    const qty = parseInteger(c.qty);
    if (qty === undefined) issue("error", "bad-qty", `Invalid inventory quantity "${c.qty}"`);
    else if (qty != null && qty < 0) issue("error", "negative-stock", `Negative inventory quantity (${qty})`);
    else if (qty != null && qty > 1_000_000) issue("error", "bad-qty", `Inventory quantity ${qty} exceeds 1,000,000`);
    const weight = parseInteger(c.weight);
    if (weight === undefined || (weight != null && (weight < 0 || weight > 1_000_000))) issue("error", "bad-weight", `Invalid weight "${c.weight}" (grams, 0 to 1,000,000)`);
    if (price != null && price === 0) issue("warning", "zero-price", "Price is 0");
    if (price != null && compare != null && compare > 0 && compare <= price) issue("warning", "compare-not-higher", "Compare-at price is not higher than price; it will be ignored");
    if (cost != null && price != null && cost > price) issue("warning", "cost-above-price", "Cost is higher than price");

    let sku = (c.sku ?? "").trim();
    if (sku) {
      if (!/^[A-Za-z0-9][A-Za-z0-9._\-/]{0,63}$/.test(sku)) {
        issue("error", "bad-sku", `Invalid SKU "${sku.slice(0, 40)}" (letters, digits, . _ - / ; max 64)`);
        sku = "";
      } else {
        const prev = seenSku.get(sku.toLowerCase());
        if (prev) issue("error", "duplicate-sku-in-file", `SKU "${sku}" already used on line ${prev}`);
        else seenSku.set(sku.toLowerCase(), line);
      }
    }

    const options = [c.opt1Value || null, c.opt2Value || null, c.opt3Value || null].map((v) => (v ? v.slice(0, 60) : null));
    const marketPrices: VariantDraft["marketPrices"] = {};
    for (const [k, v] of Object.entries(c)) {
      const m = /^(price|compare):(.+)$/.exec(k);
      if (!m || !v) continue;
      const cur = marketCurrency.get(m[2]);
      if (!cur) continue; // already reported once as unknown-market
      const minor = parseMoney(v, cur);
      if (minor === undefined || minor === null) {
        issue("error", "bad-market-price", `Invalid ${m[1]} for market "${m[2]}": "${v}"`);
        continue;
      }
      const slot = (marketPrices[m[2]] ??= {});
      if (m[1] === "price") slot.pricePaise = minor;
      else slot.comparePaise = minor;
    }

    const variant: VariantDraft = {
      line,
      sku,
      barcode: c.barcode ? c.barcode.slice(0, 64) : null,
      pricePaise: price ?? null,
      comparePaise: compare ?? null,
      costPaise: cost ?? null,
      stock: qty ?? null,
      weightGrams: weight ?? null,
      options,
      imageSrc: c.variantImage || null,
      marketPrices,
    };
    d.variants.push(variant);
  }

  for (const d of order) finalizeProduct(d);
  return { drafts: order, fileIssues };
}

/** Cross-row checks once all rows of a product are known. */
function finalizeProduct(d: ProductDraft) {
  const issue = (line: number, level: Issue["level"], code: string, message: string) => d.issues.push({ line, handle: d.handle, level, code, message });
  if (!d.title) issue(d.firstLine, "error", "missing-title", "Missing title (needed on the first row of each product)");
  if (d.variants.length === 0) {
    issue(d.firstLine, "error", "no-variants", "Product has no variant row");
    return;
  }
  const names = d.optionNames;
  const used = [0, 1, 2].filter((i) => names[i]);
  for (const v of d.variants) {
    for (let i = 0; i < 3; i++) {
      if (v.options[i] && !names[i]) issue(v.line, "error", "option-no-name", `Option${i + 1} Value "${v.options[i]}" has no Option${i + 1} Name`);
    }
  }
  if (used.length > 0) {
    const combos = new Map<string, number>();
    for (const v of d.variants) {
      const missing = used.filter((i) => !v.options[i]);
      if (missing.length) issue(v.line, "error", "option-mismatch", `Variant is missing a value for ${missing.map((i) => `"${names[i]}"`).join(", ")}`);
      const key = used.map((i) => (v.options[i] ?? "").toLowerCase()).join("\u0000");
      const prev = combos.get(key);
      if (prev) issue(v.line, "error", "duplicate-variant", `Same option combination as line ${prev}`);
      else combos.set(key, v.line);
    }
  } else if (d.variants.length > 1) {
    issue(d.variants[1].line, "error", "option-mismatch", "Several variant rows but no Option Name; add Option1 Name/Value to tell them apart");
  }
  // Variant image must be one of the product's images (warning only)
  for (const v of d.variants) {
    if (v.imageSrc && !d.images.some((im) => im.src === v.imageSrc)) issue(v.line, "warning", "variant-image-unknown", "Variant Image is not among this product's Image Src values; ignored");
  }
  // Images sorted by position; stable
  d.images.sort((a, b) => a.position - b.position);
}

export function countIssues(issues: Issue[]) {
  let errors = 0;
  let warnings = 0;
  for (const i of issues) {
    if (i.level === "error") errors++;
    else warnings++;
  }
  return { errors, warnings };
}
