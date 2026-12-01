import { z } from "zod";

/** llms.txt / llms-full.txt: settings schema, validation and the pure generator (llmstxt.org format). */
export const LLMS_KEY = "llms-txt";
export const LLMS_MAX_BYTES = 500 * 1024;

export const llmsSettingsSchema = z.strictObject({
  llms: z.string().max(LLMS_MAX_BYTES),
  full: z.string().max(LLMS_MAX_BYTES),
  /** true = serve the auto-generated version (ignores stored text). */
  llmsAuto: z.boolean(),
  fullAuto: z.boolean(),
});
export type LlmsSettings = z.infer<typeof llmsSettingsSchema>;
export const DEFAULT_LLMS_SETTINGS: LlmsSettings = { llms: "", full: "", llmsAuto: true, fullAuto: true };

export function parseLlmsSettings(v: unknown): LlmsSettings {
  const r = llmsSettingsSchema.safeParse(v);
  return r.success ? r.data : DEFAULT_LLMS_SETTINGS;
}

const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?:^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/;

/** UTF-8 byte length without Buffer (client-safe). */
export const byteLength = (s: string): number => new TextEncoder().encode(s).length;

/** Returns error messages for a candidate llms document (empty = valid). */
export function validateLlmsText(text: string): string[] {
  const errors: string[] = [];
  if (text.includes("\u0000")) errors.push("Contains a NUL character.");
  if (LONE_SURROGATE.test(text)) errors.push("Contains invalid UTF-8 (unpaired surrogate).");
  const bytes = byteLength(text);
  if (bytes > LLMS_MAX_BYTES) errors.push(`Too large: ${Math.ceil(bytes / 1024)} KB (limit ${LLMS_MAX_BYTES / 1024} KB).`);
  if (text.trim() && !/^# \S/m.test(text.split("\n")[0] ?? "")) errors.push("The first line should be an H1 with the site name (for example: # My Store).");
  return errors;
}

// ---- Generator ----

export type LlmsInput = {
  name: string;
  summary: string;
  siteUrl: string;
  collections: { title: string; slug: string }[];
  products: { title: string; slug: string; description?: string | null; price?: string | null }[];
  policies: { title: string; path: string }[];
  blog: { title: string; slug: string }[];
};

const oneLine = (s: string, max = 160): string => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > max ? t.slice(0, max - 1).trimEnd() + "…" : t;
};
const linkText = (s: string) => oneLine(s, 120).replace(/[[\]]/g, "");
const enc = encodeURIComponent;

function link(title: string, url: string, desc?: string | null): string {
  const d = desc ? oneLine(desc) : "";
  return `- [${linkText(title)}](${url})${d ? `: ${d}` : ""}`;
}

function header(i: LlmsInput): string[] {
  const out = [`# ${oneLine(i.name || "Store", 80)}`, ""];
  if (i.summary.trim()) out.push(`> ${oneLine(i.summary, 300)}`, "");
  return out;
}

/** Concise llms.txt: H1, blockquote summary, then sections of links. */
export function buildLlmsTxt(i: LlmsInput): string {
  const base = i.siteUrl.replace(/\/+$/, "");
  const out = header(i);
  out.push("## Store", "", link("Home", `${base}/`, "Storefront"), link("All products", `${base}/products`, "Full catalog"), "");
  if (i.collections.length) out.push("## Collections", "", ...i.collections.slice(0, 50).map((c) => link(c.title, `${base}/collections/${enc(c.slug)}`)), "");
  if (i.products.length) out.push("## Products", "", ...i.products.slice(0, 50).map((p) => link(p.title, `${base}/products/${enc(p.slug)}`, [p.price, p.description].filter(Boolean).join(" - "))), "");
  if (i.policies.length) out.push("## Policies", "", ...i.policies.slice(0, 20).map((p) => link(p.title, `${base}${p.path}`)), "");
  if (i.blog.length) out.push("## Optional", "", ...i.blog.slice(0, 20).map((b) => link(b.title, `${base}/blog/${enc(b.slug)}`)), "");
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
}

/** llms-full.txt: same structure with longer descriptions per product (still link-first, capped to the size limit). */
export function buildLlmsFullTxt(i: LlmsInput): string {
  const base = i.siteUrl.replace(/\/+$/, "");
  const out = header(i);
  out.push("## Store", "", `Website: ${base}/`, "");
  if (i.collections.length) out.push("## Collections", "", ...i.collections.map((c) => link(c.title, `${base}/collections/${enc(c.slug)}`)), "");
  if (i.products.length) {
    out.push("## Products", "");
    for (const p of i.products) {
      out.push(`### ${linkText(p.title)}`, "", `URL: ${base}/products/${enc(p.slug)}`);
      if (p.price) out.push(`Price: ${p.price}`);
      if (p.description) out.push("", oneLine(p.description, 600));
      out.push("");
    }
  }
  if (i.policies.length) out.push("## Policies", "", ...i.policies.map((p) => link(p.title, `${base}${p.path}`)), "");
  if (i.blog.length) out.push("## Optional", "", ...i.blog.map((b) => link(b.title, `${base}/blog/${enc(b.slug)}`)), "");
  let text = out.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
  // Hard cap: drop trailing lines until under the limit.
  if (byteLength(text) > LLMS_MAX_BYTES) {
    // Single pass: keep whole lines while the running byte total stays under the cap (O(n)).
    const kept: string[] = [];
    let total = 0;
    for (const line of text.split("\n")) {
      total += byteLength(line) + 1;
      if (total > LLMS_MAX_BYTES - 64) break;
      kept.push(line);
    }
    text = kept.join("\n").trimEnd() + "\n";
  }
  return text;
}
