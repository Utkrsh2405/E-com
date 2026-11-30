// Pure formatting helpers for product feeds. No DB / Next imports: unit-testable.

export interface FeedRow {
  id: string; // sku
  itemGroupId: string;
  title: string;
  description: string;
  link: string;
  imageLink: string;
  additionalImageLinks: string[];
  availability: "in stock" | "out of stock";
  price: string; // "1299.00 INR"
  salePrice?: string;
  brand: string;
  condition: "new";
  size?: string;
  color?: string;
}

export interface FeedVariantInput {
  sku: string;
  title: string | null;
  pricePaise: number;
  comparePaise: number | null;
  stock: number;
  attributes: unknown;
}

export interface FeedProductInput {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  mediaUrls: string[];
}

const INVALID_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g;
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

export function stripInvalidXmlChars(s: string): string {
  return s.replace(INVALID_XML, "").replace(LONE_SURROGATE, "");
}

export function escapeXml(s: string): string {
  return stripInvalidXmlChars(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

/** Strip markup to plain text and truncate (on code points) with an ellipsis. */
export function plainText(input: string | null | undefined, max = 5000): string {
  if (!input) return "";
  let s = input
    .replace(/<(script|style)[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<\/(p|div|li|h[1-6]|tr)\s*>|<br\s*\/?>/gi, " ")
    .replace(/<[^>]*>/g, " ");
  s = s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const cp = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : " ";
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
  s = stripInvalidXmlChars(s).replace(/\s+/g, " ").trim();
  const cps = Array.from(s);
  if (cps.length > max) s = cps.slice(0, max - 1).join("").trimEnd() + "…";
  return s;
}

/** 129900 -> "1299.00 INR" */
export function formatPrice(paise: number, currency = "INR"): string {
  const p = Math.max(0, Math.round(paise));
  const major = Math.floor(p / 100);
  const minor = String(p % 100).padStart(2, "0");
  return `${major}.${minor} ${currency}`;
}

export function absoluteUrl(base: string, pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  return base.replace(/\/+$/, "") + "/" + pathOrUrl.replace(/^\/+/, "");
}

function attr(attributes: unknown, ...keys: string[]): string | undefined {
  if (!attributes || typeof attributes !== "object" || Array.isArray(attributes)) return undefined;
  const rec = attributes as Record<string, unknown>;
  for (const k of Object.keys(rec)) {
    if (keys.includes(k.toLowerCase())) {
      const v = rec[k];
      if (typeof v === "string" || typeof v === "number") {
        const t = String(v).trim();
        if (t) return t;
      }
    }
  }
  return undefined;
}

export function buildRows(
  product: FeedProductInput,
  variants: FeedVariantInput[],
  opts: { siteUrl: string; brand: string; currency?: string },
): FeedRow[] {
  const currency = opts.currency ?? "INR";
  const media = product.mediaUrls.map((u) => absoluteUrl(opts.siteUrl, u));
  const desc = plainText(product.description) || plainText(product.title);
  return variants.map((v) => {
    const onSale = v.comparePaise != null && v.comparePaise > v.pricePaise;
    const vt = v.title && v.title.trim() && v.title !== "Default Title" ? v.title.trim() : "";
    const title = (vt ? `${product.title} - ${vt}` : product.title).slice(0, 150);
    return {
      id: v.sku,
      itemGroupId: product.id,
      title,
      description: desc,
      link: absoluteUrl(opts.siteUrl, `products/${encodeURIComponent(product.slug)}`),
      imageLink: media[0] ?? "",
      additionalImageLinks: media.slice(1, 11),
      availability: v.stock > 0 ? "in stock" : "out of stock",
      price: formatPrice(onSale ? (v.comparePaise as number) : v.pricePaise, currency),
      salePrice: onSale ? formatPrice(v.pricePaise, currency) : undefined,
      brand: opts.brand,
      condition: "new",
      size: attr(v.attributes, "size"),
      color: attr(v.attributes, "color", "colour"),
    };
  });
}

// ───────── Google Merchant RSS ─────────

export function xmlHeader(opts: { title: string; link: string; description: string }): string {
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">\n<channel>\n` +
    `<title>${escapeXml(opts.title)}</title>\n<link>${escapeXml(opts.link)}</link>\n` +
    `<description>${escapeXml(opts.description)}</description>\n`
  );
}

export const XML_FOOTER = "</channel>\n</rss>\n";

export function xmlItem(r: FeedRow): string {
  const t = (name: string, v: string | undefined) => (v ? `<${name}>${escapeXml(v)}</${name}>` : "");
  return (
    "<item>" +
    t("g:id", r.id) +
    t("g:item_group_id", r.itemGroupId) +
    t("title", r.title) +
    t("description", r.description) +
    t("link", r.link) +
    t("g:image_link", r.imageLink) +
    r.additionalImageLinks.map((u) => t("g:additional_image_link", u)).join("") +
    t("g:availability", r.availability) +
    t("g:price", r.price) +
    t("g:sale_price", r.salePrice) +
    t("g:brand", r.brand) +
    t("g:condition", r.condition) +
    t("g:size", r.size) +
    t("g:color", r.color) +
    "</item>\n"
  );
}

// ───────── Meta catalog CSV ─────────

export const CSV_COLUMNS = [
  "id", "item_group_id", "title", "description", "availability", "condition", "price", "sale_price",
  "link", "image_link", "additional_image_link", "brand", "size", "color",
] as const;

/** Quote a CSV cell and neutralize spreadsheet formula injection. */
export function csvCell(value: string | undefined | null): string {
  const raw = value ?? "";
  let s = stripInvalidXmlChars(raw);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  if (/[",\r\n\t]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function csvHeader(): string {
  return CSV_COLUMNS.join(",") + "\r\n";
}

export function csvRow(r: FeedRow): string {
  const map: Record<(typeof CSV_COLUMNS)[number], string | undefined> = {
    id: r.id,
    item_group_id: r.itemGroupId,
    title: r.title,
    description: r.description,
    availability: r.availability,
    condition: r.condition,
    price: r.price,
    sale_price: r.salePrice,
    link: r.link,
    image_link: r.imageLink,
    additional_image_link: r.additionalImageLinks.join(","),
    brand: r.brand,
    size: r.size,
    color: r.color,
  };
  return CSV_COLUMNS.map((c) => csvCell(map[c])).join(",") + "\r\n";
}
