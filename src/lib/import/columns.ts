// Canonical import fields, header auto-detection (incl. Shopify export names) and the template header row.

export const FIELDS = [
  { key: "handle", label: "Handle", aliases: ["handle", "slug", "urlhandle", "productid"] },
  { key: "title", label: "Title", aliases: ["title", "name", "productname", "producttitle"] },
  { key: "body", label: "Body", aliases: ["body", "bodyhtml", "description", "productdescription"] },
  { key: "vendor", label: "Vendor", aliases: ["vendor", "brand", "manufacturer"] },
  { key: "type", label: "Type", aliases: ["type", "producttype", "category", "productcategory"] },
  { key: "tags", label: "Tags", aliases: ["tags", "tag", "keywords"] },
  { key: "status", label: "Status", aliases: ["status", "productstatus"] },
  { key: "published", label: "Published", aliases: ["published", "visible"] },
  { key: "opt1Name", label: "Option1 Name", aliases: ["option1name", "option1"] },
  { key: "opt1Value", label: "Option1 Value", aliases: ["option1value"] },
  { key: "opt2Name", label: "Option2 Name", aliases: ["option2name", "option2"] },
  { key: "opt2Value", label: "Option2 Value", aliases: ["option2value"] },
  { key: "opt3Name", label: "Option3 Name", aliases: ["option3name", "option3"] },
  { key: "opt3Value", label: "Option3 Value", aliases: ["option3value"] },
  { key: "sku", label: "Variant SKU", aliases: ["variantsku", "sku"] },
  { key: "barcode", label: "Variant Barcode", aliases: ["variantbarcode", "barcode", "ean", "upc", "gtin"] },
  { key: "price", label: "Variant Price", aliases: ["variantprice", "price", "sellingprice", "saleprice"] },
  { key: "compare", label: "Variant Compare At Price", aliases: ["variantcompareatprice", "compareatprice", "compareprice", "mrp", "listprice"] },
  { key: "cost", label: "Variant Cost", aliases: ["variantcost", "costperitem", "cost", "costprice"] },
  { key: "qty", label: "Variant Inventory Qty", aliases: ["variantinventoryqty", "inventoryqty", "quantity", "qty", "stock", "inventory", "onhand"] },
  { key: "weight", label: "Variant Weight (g)", aliases: ["variantweightg", "variantgrams", "weightg", "grams", "weight", "weightgrams"] },
  { key: "variantImage", label: "Variant Image", aliases: ["variantimage"] },
  { key: "imageSrc", label: "Image Src", aliases: ["imagesrc", "image", "imageurl", "images"] },
  { key: "imagePos", label: "Image Position", aliases: ["imageposition", "imagepos"] },
  { key: "imageAlt", label: "Image Alt", aliases: ["imagealt", "imagealttext", "alttext"] },
  { key: "collection", label: "Collection", aliases: ["collection", "collections"] },
  { key: "seoTitle", label: "SEO Title", aliases: ["seotitle", "metatitle"] },
  { key: "seoDesc", label: "SEO Description", aliases: ["seodescription", "metadescription"] },
  { key: "hsn", label: "HSN", aliases: ["hsn", "hsncode", "hscode", "harmonizedsystemcode"] },
  { key: "pid", label: "PID", aliases: ["pid", "productcode"] },
] as const;

export type FieldKey = (typeof FIELDS)[number]["key"];
export type MarketFieldKey = `price:${string}` | `compare:${string}`;
export type MappingTarget = FieldKey | MarketFieldKey | "";
/** One entry per CSV column (same index as the header row). "" = ignore. */
export type Mapping = MappingTarget[];

const norm = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, "");
const ALIAS = new Map<string, FieldKey>();
for (const f of FIELDS) for (const a of f.aliases) if (!ALIAS.has(a)) ALIAS.set(a, f.key);
export const FIELD_KEYS = new Set<string>(FIELDS.map((f) => f.key));
const HANDLE_RE = /^[a-z0-9][a-z0-9_-]{0,60}$/;

export function isMarketTarget(t: string): t is MarketFieldKey {
  return /^(price|compare):[a-z0-9][a-z0-9_-]{0,60}$/.test(t);
}

/** Detects a single column's target from its header, or "" when unknown. */
export function detectColumn(header: string): MappingTarget {
  const h = header.trim().replace(/^﻿/, "");
  const hit = ALIAS.get(norm(h));
  if (hit) return hit;
  const m = /^(price|compare(?:\s*at)?)[\s:_-]+<?([A-Za-z0-9][A-Za-z0-9_-]*)>?$/i.exec(h);
  if (m && HANDLE_RE.test(m[2].toLowerCase())) return `${m[1].toLowerCase().startsWith("compare") ? "compare" : "price"}:${m[2].toLowerCase()}` as MarketFieldKey;
  return "";
}

/** Auto-maps all headers; a field is assigned to its first matching column only. */
export function detectMapping(headers: string[]): Mapping {
  const used = new Set<string>();
  return headers.map((h) => {
    const t = detectColumn(h);
    if (!t || used.has(t)) return "";
    used.add(t);
    return t;
  });
}

export function validateMapping(mapping: unknown, width: number): Mapping | null {
  if (!Array.isArray(mapping) || mapping.length !== width) return null;
  const seen = new Set<string>();
  const out: Mapping = [];
  for (const t of mapping) {
    if (typeof t !== "string") return null;
    if (t !== "" && !FIELD_KEYS.has(t) && !isMarketTarget(t)) return null;
    if (t !== "") {
      if (seen.has(t)) return null; // each target at most once
      seen.add(t);
    }
    out.push(t as MappingTarget);
  }
  return out;
}

export function targetLabel(t: MappingTarget): string {
  if (!t) return "Ignore column";
  if (t.startsWith("price:")) return `Price (${t.slice(6)})`;
  if (t.startsWith("compare:")) return `Compare-at (${t.slice(8)})`;
  return FIELDS.find((f) => f.key === t)?.label ?? t;
}
