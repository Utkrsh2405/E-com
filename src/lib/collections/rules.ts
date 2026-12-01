import { z } from "zod";

/**
 * Collection.rules JSON layout (both MANUAL and SMART collections):
 *
 *   {
 *     match?: "all" | "any",            // SMART only
 *     conditions?: Condition[],         // SMART only (max 20)
 *     meta?: CollectionMeta             // MANUAL + SMART: status, sort, image, banner, description, seo, pinned
 *   }
 *
 * The schema has no status column, so presentation state lives in rules.meta.
 * EVERY reader must tolerate a missing/invalid `rules` or `meta` (use parseRuleSet / parseMeta, which never throw).
 * Money values in conditions are integer minor units (paise).
 */

export const MAX_CONDITIONS = 20;
export const MAX_VALUE_LEN = 200;

export const FIELDS = ["title", "vendor", "type", "tag", "price", "compare_price", "stock", "weight", "created", "variant_option"] as const;
export type RuleField = (typeof FIELDS)[number];

export const OPERATORS = ["eq", "neq", "contains", "not_contains", "starts_with", "gt", "lt", "is_set", "is_not_set"] as const;
export type RuleOp = (typeof OPERATORS)[number];

const TEXT_OPS: RuleOp[] = ["eq", "neq", "contains", "not_contains", "starts_with", "is_set", "is_not_set"];
const NUM_OPS: RuleOp[] = ["eq", "gt", "lt"];

export const FIELD_META: Record<RuleField, { label: string; kind: "text" | "money" | "int" | "date"; ops: RuleOp[]; hint?: string }> = {
  title: { label: "Title", kind: "text", ops: ["eq", "neq", "contains", "not_contains", "starts_with"] },
  vendor: { label: "Vendor", kind: "text", ops: TEXT_OPS },
  type: { label: "Product type", kind: "text", ops: TEXT_OPS },
  tag: { label: "Tag", kind: "text", ops: ["eq", "neq", "is_set", "is_not_set"], hint: "Tags match exactly (case-sensitive)." },
  price: { label: "Price", kind: "money", ops: NUM_OPS, hint: "Matches if ANY variant satisfies it." },
  compare_price: { label: "Compare-at price", kind: "money", ops: [...NUM_OPS, "is_set", "is_not_set"], hint: "'is set' = on sale. Matches if ANY variant satisfies it." },
  stock: { label: "Inventory stock", kind: "int", ops: NUM_OPS, hint: "'greater' = any variant above; 'less'/'equals' = ALL variants." },
  weight: { label: "Weight (g)", kind: "int", ops: NUM_OPS },
  created: { label: "Created date", kind: "date", ops: ["gt", "lt"], hint: "'greater' = after, 'less' = before." },
  variant_option: { label: "Variant option value", kind: "text", ops: ["eq", "neq", "contains", "starts_with"], hint: "e.g. M or Red (matches any option slot)." },
};

export const OP_LABEL: Record<RuleOp, string> = {
  eq: "is equal to",
  neq: "is not equal to",
  contains: "contains",
  not_contains: "does not contain",
  starts_with: "starts with",
  gt: "is greater than",
  lt: "is less than",
  is_set: "is set",
  is_not_set: "is not set",
};

export const conditionSchema = z
  .object({
    field: z.enum(FIELDS),
    op: z.enum(OPERATORS),
    value: z.union([z.string().max(MAX_VALUE_LEN), z.number().finite()]).optional(),
  })
  .superRefine((c, ctx) => {
    const meta = FIELD_META[c.field];
    if (!meta.ops.includes(c.op)) {
      ctx.addIssue({ code: "custom", path: ["op"], message: `${meta.label} does not support "${OP_LABEL[c.op]}"` });
      return;
    }
    if (c.op === "is_set" || c.op === "is_not_set") return;
    const v = c.value;
    if (v === undefined || v === "") {
      ctx.addIssue({ code: "custom", path: ["value"], message: "Value is required" });
      return;
    }
    if (meta.kind === "money" || meta.kind === "int") {
      const n = typeof v === "number" ? v : Number(v);
      if (!Number.isInteger(n) || n < 0 || n > 2_000_000_000) ctx.addIssue({ code: "custom", path: ["value"], message: "Enter a whole number" });
    } else if (meta.kind === "date") {
      if (typeof v !== "string" || Number.isNaN(Date.parse(v))) ctx.addIssue({ code: "custom", path: ["value"], message: "Enter a valid date" });
    } else if (typeof v !== "string" || !v.trim()) {
      ctx.addIssue({ code: "custom", path: ["value"], message: "Value is required" });
    }
  });
export type Condition = z.infer<typeof conditionSchema>;

export const ruleSetSchema = z.object({
  match: z.enum(["all", "any"]).default("all"),
  conditions: z.array(conditionSchema).min(1, "Add at least one condition").max(MAX_CONDITIONS),
});
export type RuleSet = z.infer<typeof ruleSetSchema>;

// ---- meta ----------------------------------------------------------------

export const SORTS = ["manual", "best-selling", "newest", "price-asc", "price-desc", "alpha-asc", "alpha-desc"] as const;
export type CollectionSort = (typeof SORTS)[number];
export const SORT_LABEL: Record<CollectionSort, string> = {
  manual: "Manually",
  "best-selling": "Best selling",
  newest: "Newest first",
  "price-asc": "Price, low to high",
  "price-desc": "Price, high to low",
  "alpha-asc": "Title A-Z",
  "alpha-desc": "Title Z-A",
};

/** Same-origin path or http(s) URL only (blocks javascript:, data:, protocol-relative). */
export function isSafeImageUrl(v: string): boolean {
  if (v.length > 2048 || /[\s<>"'\\]/.test(v)) return false;
  if (v.startsWith("/")) return !v.startsWith("//");
  try {
    const u = new URL(v);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

const imageSchema = z
  .object({
    url: z.string().trim().max(2048).refine(isSafeImageUrl, "Invalid image URL"),
    alt: z.string().trim().max(300).default(""),
    mediaId: z.string().max(64).optional(),
  })
  .nullable();
export type CollectionImage = z.infer<typeof imageSchema>;

export const metaSchema = z.object({
  status: z.enum(["published", "draft"]).default("published"),
  sort: z.enum(SORTS).default("manual"),
  image: imageSchema.default(null),
  banner: imageSchema.default(null),
  description: z.string().max(5000).default(""),
  seo: z
    .object({ title: z.string().trim().max(70).default(""), description: z.string().trim().max(320).default("") })
    .default({ title: "", description: "" }),
  pinned: z.array(z.string().min(1).max(64)).max(100).default([]),
});
export type CollectionMeta = z.infer<typeof metaSchema>;

export const DEFAULT_META: CollectionMeta = metaSchema.parse({});

function isObj(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

/** Never throws; missing/invalid meta yields defaults (published, manual order). Valid fields are salvaged individually. */
export function parseMeta(rules: unknown): CollectionMeta {
  if (!isObj(rules) || !isObj(rules.meta)) return DEFAULT_META;
  const r = metaSchema.safeParse(rules.meta);
  if (r.success) return r.data;
  const raw = rules.meta;
  const out: Record<string, unknown> = {};
  for (const [k, sch] of Object.entries(metaSchema.shape)) {
    const f = (sch as z.ZodType).safeParse(raw[k]);
    if (f.success) out[k] = f.data;
  }
  return metaSchema.parse(out);
}

/** Never throws; returns null when there are no valid conditions (invalid conditions are dropped). */
export function parseRuleSet(rules: unknown): RuleSet | null {
  if (!isObj(rules) || !Array.isArray(rules.conditions)) return null;
  const conditions = rules.conditions.slice(0, MAX_CONDITIONS).flatMap((c) => {
    const r = conditionSchema.safeParse(c);
    return r.success ? [r.data] : [];
  });
  if (!conditions.length) return null;
  return { match: rules.match === "any" ? "any" : "all", conditions };
}

export function isPublished(rules: unknown): boolean {
  return parseMeta(rules).status === "published";
}

/** Compose the stored JSON object. */
export function buildRules(args: { type: "MANUAL" | "SMART"; ruleSet?: RuleSet | null; meta: CollectionMeta }): Record<string, unknown> {
  return {
    ...(args.type === "SMART" && args.ruleSet ? { match: args.ruleSet.match, conditions: args.ruleSet.conditions } : {}),
    meta: args.meta,
  };
}
