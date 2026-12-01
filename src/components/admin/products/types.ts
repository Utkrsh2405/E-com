import type { ProductOption } from "@/lib/products/variants";

export type MarketCell = { price: string; compare: string };

export type VariantState = {
  /** Stable client key (DB id for saved variants). */
  key: string;
  id?: string;
  sku: string;
  price: string;
  compare: string;
  cost: string;
  stock: string;
  stockOrig?: string;
  barcode: string;
  weight: string;
  option1: string | null;
  option2: string | null;
  option3: string | null;
  allowBackorder: boolean;
  imageMediaId: string | null;
  market: Record<string, MarketCell>;
};

export type MediaItem = { mediaId: string; url: string; alt: string; width?: number | null; height?: number | null; sizeBytes?: number | null };

export type Metafield = { key: string; label: string; type: "text" | "number" | "url" | "boolean" | "date"; value: string };

export type EditorState = {
  id?: string;
  title: string;
  slug: string;
  description: string;
  status: string;
  templateId: string;
  publishedAt: string;
  vendor: string;
  productType: string;
  tags: string[];
  collectionIds: string[];
  pid: string;
  hsnCode: string;
  weight: string;
  requiresShipping: boolean;
  trackInventory: boolean;
  options: ProductOption[];
  media: MediaItem[];
  seoTitle: string;
  seoDescription: string;
  metafields: Metafield[];
  variants: VariantState[];
};

export type MarketInfo = {
  id: string;
  name: string;
  handle: string;
  currency: string;
  isPrimary: boolean;
  fxRate: number | null;
  priceAdjustmentBp: number;
  roundingMode: string;
};

export type Facets = {
  vendors: string[];
  types: string[];
  tags: string[];
  collections: { id: string; title: string }[];
  markets: MarketInfo[];
};

let seq = 0;
export const newKey = () => `n${Date.now().toString(36)}${(seq++).toString(36)}`;

export const emptyVariant = (over: Partial<VariantState> = {}): VariantState => ({
  key: newKey(),
  sku: "",
  price: "",
  compare: "",
  cost: "",
  stock: "0",
  barcode: "",
  weight: "",
  option1: null,
  option2: null,
  option3: null,
  allowBackorder: false,
  imageMediaId: null,
  market: {},
  ...over,
});

export const emptyState = (): EditorState => ({
  title: "",
  slug: "",
  description: "",
  status: "DRAFT",
  templateId: "default",
  publishedAt: "",
  vendor: "",
  productType: "",
  tags: [],
  collectionIds: [],
  pid: "",
  hsnCode: "",
  weight: "",
  requiresShipping: true,
  trackInventory: true,
  options: [],
  media: [],
  seoTitle: "",
  seoDescription: "",
  metafields: [],
  variants: [emptyVariant()],
});

/** What the Server Action receives (validated again server-side). */
export function toPayload(s: EditorState) {
  return {
    id: s.id,
    title: s.title,
    slug: s.slug,
    description: s.description,
    status: s.status,
    templateId: s.templateId,
    publishedAt: s.publishedAt,
    vendor: s.vendor,
    productType: s.productType,
    tags: s.tags,
    collectionIds: s.collectionIds,
    pid: s.pid,
    hsnCode: s.hsnCode,
    weight: s.weight,
    requiresShipping: s.requiresShipping,
    trackInventory: s.trackInventory,
    options: s.options,
    media: s.media.map((m) => ({ mediaId: m.mediaId, alt: m.alt })),
    seoTitle: s.seoTitle,
    seoDescription: s.seoDescription,
    metafields: s.metafields,
    variants: s.variants.map((v) => ({
      id: v.id,
      key: v.key,
      sku: v.sku,
      price: v.price,
      compare: v.compare,
      cost: v.cost,
      stock: v.stock === "" ? 0 : v.stock,
      stockOrig: v.stockOrig === undefined ? undefined : v.stockOrig,
      barcode: v.barcode,
      weight: v.weight,
      option1: v.option1 ?? "",
      option2: v.option2 ?? "",
      option3: v.option3 ?? "",
      allowBackorder: v.allowBackorder,
      imageMediaId: v.imageMediaId,
      market: Object.fromEntries(Object.entries(v.market).filter(([, c]) => c.price !== "" || c.compare !== "")),
    })),
  };
}
