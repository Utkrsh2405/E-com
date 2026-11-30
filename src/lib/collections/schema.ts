import { z } from "zod";
import { buildRules, metaSchema, ruleSetSchema } from "./rules";

export const COLLECTION_TEMPLATES = ["default", "grid-4", "editorial-lookbook", "sidebar-filter"] as const;

const slugRe = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const MAX_COLLECTION_PRODUCTS = 5000;

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 200);
}

function jsonField(raw: unknown, fallback: unknown) {
  if (typeof raw !== "string" || !raw.trim()) return fallback;
  if (raw.length > 100_000) return Symbol.for("too-big");
  try {
    return JSON.parse(raw);
  } catch {
    return Symbol.for("bad-json");
  }
}

export const collectionSchema = z
  .object({
    title: z.string().trim().min(1, "Title is required").max(200),
    slug: z.string().trim().toLowerCase().min(1, "Slug is required").max(200).regex(slugRe, "Lowercase letters, numbers and hyphens only"),
    type: z.enum(["MANUAL", "SMART"]),
    template: z.enum(COLLECTION_TEMPLATES).default("default"),
    ruleSet: z.unknown().optional(),
    meta: z.unknown().optional(),
    productIds: z.array(z.string().min(1).max(64)).max(MAX_COLLECTION_PRODUCTS).default([]),
  })
  .transform((v, ctx) => {
    const meta = metaSchema.safeParse(v.meta ?? {});
    if (!meta.success) {
      ctx.addIssue({ code: "custom", path: ["meta"], message: meta.error.issues[0]?.message ?? "Invalid collection settings" });
      return z.NEVER;
    }
    let ruleSet = null;
    if (v.type === "SMART") {
      const rs = ruleSetSchema.safeParse(v.ruleSet);
      if (!rs.success) {
        ctx.addIssue({ code: "custom", path: ["rules"], message: rs.error.issues[0]?.message ?? "Invalid rules" });
        return z.NEVER;
      }
      ruleSet = rs.data;
    }
    const productIds = v.type === "MANUAL" ? [...new Set(v.productIds)] : [];
    // pinned ids only make sense for members of a manual collection; smart collections may pin any product id
    const pinned = v.type === "MANUAL" ? meta.data.pinned.filter((id) => productIds.includes(id)) : meta.data.pinned;
    const finalMeta = { ...meta.data, pinned };
    return {
      title: v.title,
      slug: v.slug,
      type: v.type,
      templateId: v.template === "default" ? null : v.template,
      meta: finalMeta,
      rules: buildRules({ type: v.type, ruleSet, meta: finalMeta }),
      productIds,
    };
  });

export type CollectionInput = z.output<typeof collectionSchema>;

/** Parse the FormData fields submitted by the collection form. */
export function parseCollectionForm(fd: FormData) {
  const productIds = jsonField(fd.get("productIds"), []);
  const ruleSet = jsonField(fd.get("ruleSet"), null);
  const meta = jsonField(fd.get("meta"), {});
  const bad = [productIds, ruleSet, meta].some((x) => typeof x === "symbol");
  if (bad) return { ok: false as const, issues: { form: "Submitted data was invalid" } };
  const res = collectionSchema.safeParse({
    title: fd.get("title"),
    slug: fd.get("slug"),
    type: fd.get("type"),
    template: fd.get("template") || "default",
    ruleSet,
    meta,
    productIds,
  });
  if (res.success) return { ok: true as const, data: res.data };
  const issues: Record<string, string> = {};
  for (const i of res.error.issues) issues[String(i.path[0] ?? "form")] ??= i.message;
  return { ok: false as const, issues };
}
