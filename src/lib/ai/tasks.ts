import { z } from "zod";
import { AVAILABLE_METRIC_IDS, DIMENSIONS, DIMENSION_IDS, MAX_DIMENSIONS, METRICS, lastDaysRange } from "@/lib/reports/catalog";
import { parseDefinition, type ReportDefinition } from "@/lib/reports/schema";
import type { PermissionKey } from "@/lib/rbac";
import { BASE_RULES, JSON_RULES, TONES, scrubPii, stripLinks, toneGuide, wrapUntrusted } from "./prompt";

// Pure registry: schemas + prompts. No DB / framework imports (unit-testable).

export const AI_FEATURES = ["blog", "catalog", "pages", "reports"] as const;
export type AiFeature = (typeof AI_FEATURES)[number];
export const AI_FEATURE_LABELS: Record<AiFeature, string> = {
  blog: "Blog and CMS writing",
  catalog: "Products and collections",
  pages: "Pages and SEO",
  reports: "Reports and insights",
};

export const AI_HOURLY_LIMIT = 30;
export const AI_LIMIT_WINDOW_SEC = 3600;

const tone = z.enum(TONES).default("professional");
const str = (max: number) => z.string().trim().max(max);
const req = (max: number) => str(max).min(1);
const out = (max: number) => z.string().trim().min(1).max(max).transform(stripLinks);
const cell = z.union([z.string().max(200), z.number(), z.null()]);
const MAX_KEYS = 30;
const capKeys = <T extends Record<string, unknown>>(o: T) => Object.keys(o).length <= MAX_KEYS;
const row = z.record(z.string().max(60), cell).refine(capKeys, "Too many columns");

export interface TaskDef<S extends z.ZodType, O extends z.ZodType> {
  feature: AiFeature;
  permission: PermissionKey;
  input: S;
  output: O;
  /** Human description of the JSON shape, shown to the model. */
  shape: string;
  system: (i: z.output<S>) => string;
  user: (i: z.output<S>) => string;
}
function def<S extends z.ZodType, O extends z.ZodType>(d: TaskDef<S, O>) {
  return d;
}

const sys = (role: string, i?: { tone?: (typeof TONES)[number] }) =>
  [BASE_RULES, role, i?.tone ? `Tone: ${toneGuide(i.tone)}.` : "", JSON_RULES].filter(Boolean).join("\n");

const seoOut = z.object({
  seoTitle: out(80),
  metaDescription: out(200),
  keywords: z.array(out(60)).max(12).default([]),
});
const SEO_RULES =
  "SEO rules: seoTitle at most 60 characters, metaDescription 120-155 characters, keywords 5-8 short phrases. Accurate and specific; no clickbait, no keyword stuffing.";

const seoInput = z.object({ title: req(300), description: str(4000).default(""), tone });
const seoUser = (kind: string) => (i: z.output<typeof seoInput>) =>
  `Write search metadata for this ${kind}.\n${wrapUntrusted("item", `Title: ${i.title}\nDescription: ${i.description}`)}`;

export const AI_TASKS = {
  "blog.titles": def({
    feature: "blog",
    permission: "pages:write",
    input: z.object({ topic: str(500).default(""), content: str(6000).default(""), tone }),
    output: z.object({ titles: z.array(out(140)).min(1).max(8) }),
    shape: '{"titles": string[5]}',
    system: (i) => sys("Task: propose 5 distinct, compelling blog post titles (under 70 characters each).", i),
    user: (i) => `Suggest titles.\n${wrapUntrusted("topic", i.topic)}\n${wrapUntrusted("draft", i.content, 6000)}`,
  }),
  "blog.seo": def({
    feature: "blog",
    permission: "pages:write",
    input: z.object({ title: str(300).default(""), content: req(12_000), tone }),
    output: seoOut.extend({
      excerpt: out(320),
      tags: z.array(out(40)).max(8).default([]),
      category: out(60),
    }),
    shape:
      '{"seoTitle": string, "metaDescription": string, "keywords": string[], "excerpt": string, "tags": string[], "category": string}',
    system: (i) =>
      sys(
        `Task: produce SEO metadata for a blog post. ${SEO_RULES} excerpt is 1-2 sentences (under 250 characters). tags: 3-6 lowercase tags. category: one short category name.`,
        i,
      ),
    user: (i) => `Analyse this post.\n${wrapUntrusted("title", i.title)}\n${wrapUntrusted("post", i.content)}`,
  }),
  "blog.excerpt": def({
    feature: "blog",
    permission: "pages:write",
    input: z.object({ title: str(300).default(""), content: req(12_000), tone }),
    output: z.object({ excerpt: out(320) }),
    shape: '{"excerpt": string}',
    system: (i) => sys("Task: write a post excerpt of 1-2 sentences (under 250 characters) that summarises the text.", i),
    user: (i) => `Summarise.\n${wrapUntrusted("title", i.title)}\n${wrapUntrusted("post", i.content)}`,
  }),
  "blog.outline": def({
    feature: "blog",
    permission: "pages:write",
    input: z.object({ topic: req(500), content: str(4000).default(""), tone }),
    output: z.object({
      outline: z.array(z.object({ heading: out(140), points: z.array(out(240)).max(6).default([]) })).min(1).max(12),
    }),
    shape: '{"outline": [{"heading": string, "points": string[]}]}',
    system: (i) => sys("Task: draft a blog outline with 4-8 sections. Each section has a heading and 2-4 bullet points.", i),
    user: (i) => `Create an outline.\n${wrapUntrusted("topic", i.topic)}\n${wrapUntrusted("notes", i.content, 4000)}`,
  }),
  "blog.rewrite": def({
    feature: "blog",
    permission: "pages:write",
    input: z.object({
      instruction: z.enum(["improve", "shorten", "expand", "simplify", "friendlier", "fix_grammar"]),
      text: req(6000),
      tone,
    }),
    output: z.object({ text: z.string().trim().min(1).max(12_000).transform(stripLinks) }),
    shape: '{"text": string}',
    system: (i) =>
      sys(
        `Task: rewrite the selected text. Instruction: ${i.instruction.replace("_", " ")}. Keep the meaning, facts and any markdown formatting. Return only the rewritten text in "text".`,
        i,
      ),
    user: (i) => `Rewrite this selection.\n${wrapUntrusted("selection", i.text, 6000)}`,
  }),
  "blog.continue": def({
    feature: "blog",
    permission: "pages:write",
    input: z.object({ content: req(8000), tone }),
    output: z.object({ text: z.string().trim().min(1).max(6000).transform(stripLinks) }),
    shape: '{"text": string}',
    system: (i) =>
      sys('Task: continue the draft with the next 1-3 paragraphs, matching its voice and format. Do not repeat existing text. Return only the new text in "text".', i),
    user: (i) => `Continue this draft.\n${wrapUntrusted("draft", i.content.slice(-6000), 6000)}`,
  }),
  "blog.altText": def({
    feature: "blog",
    permission: "pages:write",
    input: z.object({ context: req(1000) }),
    output: z.object({ altText: out(160) }),
    shape: '{"altText": string}',
    system: () =>
      sys("Task: write concise descriptive image alt text (under 125 characters, no 'image of'). You cannot see the image; infer only from the filename, caption and surrounding text given."),
    user: (i) => `Write alt text.\n${wrapUntrusted("image_context", i.context, 1000)}`,
  }),
  "blog.seoFix": def({
    feature: "blog",
    permission: "pages:write",
    input: z.object({
      title: str(300).default(""),
      metaDescription: str(400).default(""),
      excerpt: str(600).default(""),
      content: str(8000).default(""),
      checks: z.array(z.object({ label: req(160), pass: z.boolean(), hint: str(300).optional() })).max(40),
    }),
    output: z.object({
      edits: z
        .array(
          z.object({
            field: z.enum(["seoTitle", "metaDescription", "excerpt", "keywords", "content"]),
            value: out(2000),
            reason: out(300),
          }),
        )
        .max(10),
    }),
    shape:
      '{"edits": [{"field": "seoTitle"|"metaDescription"|"excerpt"|"keywords"|"content", "value": string, "reason": string}]}',
    system: () =>
      sys("Task: the post failed some SEO checks. Propose concrete edits that fix ONLY the failing checks. For field 'content', value is a short sentence or heading to add and reason says where. Keep each value ready to paste."),
    user: (i) =>
      `${wrapUntrusted(
        "failing_checks",
        i.checks
          .filter((c) => !c.pass)
          .map((c) => `- ${c.label}${c.hint ? ` (${c.hint})` : ""}`)
          .join("\n") || "- none",
        4000,
      )}\n${wrapUntrusted("post", `Title: ${i.title}\nMeta: ${i.metaDescription}\nExcerpt: ${i.excerpt}\nBody: ${i.content}`, 9000)}`,
  }),
  "product.description": def({
    feature: "catalog",
    permission: "products:write",
    input: z.object({
      title: req(300),
      category: str(120).default(""),
      attributes: z.record(z.string().max(60), str(300)).refine(capKeys, "Too many attributes").default({}),
      tone,
    }),
    output: z.object({ description: out(3000), bullets: z.array(out(200)).max(8).default([]) }),
    shape: '{"description": string, "bullets": string[]}',
    system: (i) =>
      sys("Task: write a product description of 2-3 short paragraphs plus 3-6 benefit bullets. Use only the supplied attributes; do not invent specifications, materials or claims.", i),
    user: (i) =>
      `Describe this product.\n${wrapUntrusted(
        "product",
        `Title: ${i.title}\nCategory: ${i.category}\n${Object.entries(i.attributes)
          .slice(0, 30)
          .map(([k, v]) => `${k}: ${v}`)
          .join("\n")}`,
      )}`,
  }),
  "product.seo": def({
    feature: "catalog",
    permission: "products:write",
    input: seoInput,
    output: seoOut,
    shape: '{"seoTitle": string, "metaDescription": string, "keywords": string[]}',
    system: (i) => sys(`Task: write SEO metadata for a product page. ${SEO_RULES}`, i),
    user: seoUser("product"),
  }),
  "collection.seo": def({
    feature: "catalog",
    permission: "collections:write",
    input: seoInput,
    output: seoOut,
    shape: '{"seoTitle": string, "metaDescription": string, "keywords": string[]}',
    system: (i) => sys(`Task: write SEO metadata for a collection (category) page. ${SEO_RULES}`, i),
    user: seoUser("collection"),
  }),
  "page.seo": def({
    feature: "pages",
    permission: "pages:write",
    input: seoInput,
    output: seoOut,
    shape: '{"seoTitle": string, "metaDescription": string, "keywords": string[]}',
    system: (i) => sys(`Task: write SEO metadata for a storefront page. ${SEO_RULES}`, i),
    user: seoUser("page"),
  }),
  "report.nlToDefinition": def({
    feature: "reports",
    permission: "reports:read",
    input: z.object({ question: req(500) }),
    output: z
      .object({ definition: z.unknown(), explanation: out(400) })
      .transform((v, ctx) => {
        const r = parseDefinition(v.definition);
        if (!r.ok) {
          ctx.addIssue({ code: "custom", message: r.error });
          return z.NEVER;
        }
        return { definition: r.value as ReportDefinition, explanation: v.explanation };
      }),
    shape:
      '{"definition": {"dateRange": {"from": "YYYY-MM-DD", "to": "YYYY-MM-DD"}, "metrics": string[], "dimensions": string[], "filters": {"excludeCancelled": boolean, "paymentMethods": [], "collectionSlugs": [], "utmSources": []}, "limit": number, "chart": "auto"|"line"|"area"|"bar"|"hbar"|"donut"}, "explanation": string}',
    system: () => {
      const today = new Date().toISOString().slice(0, 10);
      const r30 = lastDaysRange(30);
      return [
        sys("Task: convert the user's question into a report-builder definition."),
        `Today is ${today}. Dates are UTC YYYY-MM-DD; the range must be at most 400 days. Example last 30 days: ${r30.from} to ${r30.to}.`,
        `Use ONLY these metric ids (1-8): ${AVAILABLE_METRIC_IDS.map((m) => `${m} (${METRICS[m].label})`).join(", ")}.`,
        `Use ONLY these dimension ids (0-${MAX_DIMENSIONS}): ${DIMENSION_IDS.map((d) => `${d} (${DIMENSIONS[d].label})`).join(", ")}.`,
        "If the question needs data that no listed metric covers, pick the closest metrics and say so in explanation. limit defaults to 100 (max 1000). Use a time dimension (date/week/month) for trends.",
      ].join("\n");
    },
    user: (i) => `Build a definition for this question.\n${wrapUntrusted("question", i.question, 500)}`,
  }),
  "report.insights": def({
    feature: "reports",
    permission: "reports:read",
    input: z.object({
      title: str(200).default(""),
      columns: z.array(str(80)).max(12).default([]),
      rows: z.array(row).max(60),
    }),
    output: z.object({
      markdown: z.string().trim().min(1).max(6000).transform(stripLinks),
      actions: z.array(out(300)).max(6).default([]),
    }),
    shape: '{"markdown": string, "actions": string[]}',
    system: () =>
      sys(
        'Task: analyse aggregated report rows. "markdown" has a short summary and 3-5 bullet insights (use "## " headings, "- " bullets and **bold** only; no tables). "actions" lists up to 5 concrete recommended next steps. State only numbers present in the data (money columns may be in paise: 100 paise = 1 INR; say INR). If the data is too thin to conclude, say so.',
      ),
    user: (i) =>
      `${wrapUntrusted("report_title", scrubPii(i.title), 200)}\n${wrapUntrusted("rows", scrubPii(JSON.stringify({ columns: i.columns, rows: i.rows })), 14_000)}`,
  }),
  "report.explain": def({
    feature: "reports",
    permission: "reports:read",
    input: z.object({
      question: req(500),
      rows: z.array(row).max(40).default([]),
    }),
    output: z.object({ markdown: z.string().trim().min(1).max(4000).transform(stripLinks) }),
    shape: '{"markdown": string}',
    system: () =>
      sys('Task: explain a metric, chart or number to a store owner in plain language (under 200 words, "- " bullets and **bold** allowed). Use only numbers present in the supplied data; otherwise explain the concept generally.'),
    user: (i) =>
      `Explain.\n${wrapUntrusted("question", scrubPii(i.question), 500)}\n${wrapUntrusted("rows", scrubPii(JSON.stringify(i.rows)), 8000)}`,
  }),
} as const;

export type AiTaskId = keyof typeof AI_TASKS;
export type AiInput<T extends AiTaskId> = z.input<(typeof AI_TASKS)[T]["input"]>;
export type AiOutput<T extends AiTaskId> = z.output<(typeof AI_TASKS)[T]["output"]>;

export const isAiTask = (s: unknown): s is AiTaskId => typeof s === "string" && Object.prototype.hasOwnProperty.call(AI_TASKS, s);

export type AiErrorCode = "not_configured" | "rate_limited" | "failed" | "forbidden" | "disabled";
export type AiResult<T> = { ok: true; data: T } | { ok: false; error: string; code: AiErrorCode };
