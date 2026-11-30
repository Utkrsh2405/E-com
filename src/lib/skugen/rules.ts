import { z } from "zod";

// Pure (no I/O) rule model + generators for SKUs and PIDs.

export const idRulesSchema = z.object({
  sku: z.object({
    /** Tokens: {VENDORn} {TITLEn} {OPT1n} {OPT2n} {OPT3n} {SEQn} {RANDOMn}; n = length (optional). */
    pattern: z.string().trim().min(1).max(120),
    /** Joins pattern segments; empty segments (e.g. missing option) are dropped with their separator. */
    separator: z.string().max(1).regex(/^[-_./]?$/, "Use - _ . / or empty"),
    uppercase: z.boolean(),
    /** Removes look-alike letters (I, O, L) from vendor/title/random parts so SKUs are easy to read out loud. */
    stripAmbiguous: z.boolean(),
  }),
  pid: z.object({
    prefix: z.string().trim().max(12).regex(/^[A-Za-z0-9_-]*$/, "Letters, digits, - and _ only"),
    padding: z.number().int().min(1).max(12),
    start: z.number().int().min(1).max(999_999_999),
  }),
});
export type IdRules = z.infer<typeof idRulesSchema>;
export type SkuRule = IdRules["sku"];
export type PidRule = IdRules["pid"];

export const DEFAULT_ID_RULES: IdRules = {
  sku: { pattern: "{VENDOR3}-{TITLE4}-{OPT1}-{OPT2}-{SEQ4}", separator: "-", uppercase: true, stripAmbiguous: false },
  pid: { prefix: "PID-", padding: 6, start: 1 },
};

/** Tolerant parse of the stored value: invalid/missing parts fall back to defaults. */
export function parseIdRules(v: unknown): IdRules {
  const full = idRulesSchema.safeParse(v);
  if (full.success) return full.data;
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const sku = idRulesSchema.shape.sku.safeParse(o.sku);
  const pid = idRulesSchema.shape.pid.safeParse(o.pid);
  return { sku: sku.success ? sku.data : DEFAULT_ID_RULES.sku, pid: pid.success ? pid.data : DEFAULT_ID_RULES.pid };
}

export const SKU_TOKENS = ["VENDOR", "TITLE", "OPT1", "OPT2", "OPT3", "SEQ", "RANDOM"] as const;
const TOKEN_RE = /\{(VENDOR|TITLE|OPT1|OPT2|OPT3|SEQ|RANDOM)(\d{0,2})\}/g;
const DEFAULT_LEN: Record<string, number> = { VENDOR: 3, TITLE: 3, OPT1: 3, OPT2: 3, OPT3: 3, SEQ: 4, RANDOM: 4 };
const RANDOM_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no look-alikes

export type SkuContext = { title: string; vendor?: string | null; options: string[]; seq: number };

/** Unknown tokens (e.g. {FOO}) present in a pattern, for UI validation. */
export function unknownTokens(pattern: string): string[] {
  const out: string[] = [];
  for (const m of pattern.matchAll(/\{([^{}]*)\}/g)) {
    if (!/^(VENDOR|TITLE|OPT[123]|SEQ|RANDOM)\d{0,2}$/.test(m[1])) out.push(m[0]);
  }
  return out;
}

const alnum = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9]/g, "");

/** Generates a SKU (not yet checked for uniqueness). `rand` is injectable for tests; must return [0,1). */
export function generateSku(rule: SkuRule, ctx: SkuContext, rand: () => number = Math.random): string {
  const strip = (s: string) => (rule.stripAmbiguous ? s.replace(/[ILOilo]/g, "") : s);
  const render = (segment: string) =>
    segment.replace(TOKEN_RE, (_m, name: string, n: string) => {
      const len = n ? Math.max(1, Number(n)) : DEFAULT_LEN[name];
      switch (name) {
        case "VENDOR":
          return strip(alnum(ctx.vendor ?? "")).slice(0, len);
        case "TITLE":
          return strip(alnum(ctx.title)).slice(0, len);
        case "OPT1":
        case "OPT2":
        case "OPT3":
          return alnum(ctx.options[Number(name[3]) - 1] ?? "").slice(0, len);
        case "SEQ":
          return String(Math.max(0, Math.floor(ctx.seq))).padStart(len, "0");
        default: {
          let r = "";
          for (let i = 0; i < len; i++) r += RANDOM_ALPHABET[Math.floor(rand() * RANDOM_ALPHABET.length)];
          return r;
        }
      }
    });
  const sep = rule.separator;
  let out = sep ? rule.pattern.split(sep).map(render).filter((s) => s.length > 0).join(sep) : render(rule.pattern);
  if (rule.uppercase) out = out.toUpperCase();
  out = out.replace(/[^A-Za-z0-9\-_./]/g, "").slice(0, 60);
  return out || `SKU${String(Math.max(0, Math.floor(ctx.seq))).padStart(4, "0")}`;
}

/** Appends -2, -3... until `taken` says the candidate is free. `taken` is pure/sync (callers pre-load a Set). */
export function makeUnique(base: string, taken: (s: string) => boolean, sep = "-"): string {
  if (!taken(base)) return base;
  for (let i = 2; i < 10_000; i++) {
    const c = `${base}${sep || "-"}${i}`;
    if (!taken(c)) return c;
  }
  return `${base}${sep || "-"}${Date.now().toString(36).toUpperCase()}`;
}

export function formatPid(rule: PidRule, n: number): string {
  return `${rule.prefix}${String(n).padStart(rule.padding, "0")}`;
}

/** Counter values start at 1; map to `rule.start`. */
export const counterToPidNumber = (rule: PidRule, counter: number) => rule.start + counter - 1;

export function validateRules(r: unknown): { ok: true; rules: IdRules; warnings: string[] } | { ok: false; errors: string[] } {
  const p = idRulesSchema.safeParse(r);
  if (!p.success) return { ok: false, errors: p.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) };
  const bad = unknownTokens(p.data.sku.pattern);
  if (bad.length) return { ok: false, errors: [`Unknown token(s): ${bad.join(", ")}`] };
  const warnings: string[] = [];
  if (!/\{SEQ\d{0,2}\}|\{RANDOM\d{0,2}\}/.test(p.data.sku.pattern)) {
    warnings.push("Pattern has no {SEQn} or {RANDOMn}: uniqueness suffixes (-2, -3) will be appended on collisions.");
  }
  return { ok: true, rules: p.data, warnings };
}
