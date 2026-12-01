import type { ParsedStatus } from "./values";

export type ImportMode = "upsert" | "skip" | "create";

export type ImportOptions = {
  mode: ImportMode;
  /** Create collections that are referenced but do not exist. */
  createCollections: boolean;
  /** Download Image Src URLs into media storage (otherwise images are ignored with a warning). */
  downloadImages: boolean;
  /** Auto-generate PIDs and blank SKUs by the rules in Settings > IDs. */
  autoIds: boolean;
};

export const DEFAULT_OPTIONS: ImportOptions = { mode: "upsert", createCollections: false, downloadImages: true, autoIds: true };

export type Issue = {
  line: number; // 1-based line number in the uploaded file (header = 1)
  handle: string;
  level: "error" | "warning";
  code: string;
  message: string;
};

export type VariantDraft = {
  line: number;
  sku: string; // "" = generate
  barcode: string | null;
  pricePaise: number | null;
  comparePaise: number | null;
  costPaise: number | null;
  stock: number | null;
  weightGrams: number | null;
  options: (string | null)[]; // length 3
  imageSrc: string | null; // Variant Image
  marketPrices: Record<string, { pricePaise?: number; comparePaise?: number | null }>; // by market handle
};

export type ImageDraft = { line: number; src: string; position: number; alt: string | null };

export type ProductDraft = {
  handle: string;
  firstLine: number;
  title: string;
  body: string | null;
  vendor: string | null;
  type: string | null;
  tags: string[] | null; // null = column absent/blank
  status: ParsedStatus | null;
  pid: string | null;
  hsn: string | null;
  seoTitle: string | null;
  seoDesc: string | null;
  collections: string[];
  optionNames: (string | null)[]; // length 3
  variants: VariantDraft[];
  images: ImageDraft[];
  issues: Issue[];
};

export type ProductAction = "create" | "update" | "skip";

export type CheckedProduct = {
  draft: ProductDraft;
  action: ProductAction;
  existingId: string | null;
  blocked: boolean; // has errors -> not imported
  /** Collection keys (slug/title as typed) that resolved / did not resolve. */
  collectionIds: string[];
  missingCollections: string[];
};

export type ImportSummary = {
  products: number;
  variants: number;
  toCreate: number;
  toUpdate: number;
  skipped: number;
  blocked: number;
  errors: number;
  warnings: number;
  images: number;
  missingCollections: string[];
};

/** Lookups needed by the DB-dependent validation; built by lookups.ts, or by hand in tests. */
export type Lookups = {
  productsBySlug: Map<string, { id: string; pid: string | null }>;
  /** lower-cased SKU -> owner */
  skuOwner: Map<string, { productId: string; slug: string }>;
  pidOwner: Map<string, string>; // pid -> slug
  productsByPid: Map<string, { id: string; slug: string }>;
  collections: Map<string, string>; // lower-cased slug OR title -> id
  marketCurrency: Map<string, string>; // market handle -> currency
};
