import { Prisma } from "@/generated/prisma/client";
import { z } from "zod";

// Customer filters and saved SEGMENTS share ONE rule language, translated to parameterised SQL.
// Identifiers/columns come from the hard-coded FIELD map below; every value is bound (Prisma.sql), never concatenated.
// Query shape (see queries.ts):  FROM "Customer" c LEFT JOIN <stats> s ON ... LEFT JOIN LATERAL <primary address> ad ON true

export const FIELD_DEFS = {
  tags: { label: "Tag", kind: "tag", ops: ["has", "not_has"] },
  spent: { label: "Total spent", kind: "money", ops: ["gte", "lte", "gt", "lt", "eq"] },
  orders: { label: "Number of orders", kind: "int", ops: ["gte", "lte", "gt", "lt", "eq"] },
  aov: { label: "Average order value", kind: "money", ops: ["gte", "lte", "gt", "lt"] },
  last_order_days: { label: "Last order", kind: "days", ops: ["within", "older", "never"] },
  created_days: { label: "Customer since", kind: "days", ops: ["within", "older"] },
  marketing: { label: "Marketing consent", kind: "bool", ops: ["is"] },
  country: { label: "Country (ISO2)", kind: "country", ops: ["eq"] },
  state: { label: "State / region", kind: "text", ops: ["eq"] },
  email_domain: { label: "Email domain", kind: "text", ops: ["eq"] },
} as const;
export type FieldName = keyof typeof FIELD_DEFS;
export const FIELD_NAMES = Object.keys(FIELD_DEFS) as FieldName[];

export const OP_LABELS: Record<string, string> = {
  has: "has tag", not_has: "does not have tag", gte: "at least", lte: "at most", gt: "more than", lt: "less than", eq: "is",
  within: "within last (days)", older: "more than (days) ago", never: "never ordered", is: "is",
};

export const ruleSchema = z.object({
  field: z.enum(FIELD_NAMES as [FieldName, ...FieldName[]]),
  op: z.string().max(12),
  value: z.union([z.string().max(100), z.number().finite(), z.boolean()]),
});
export const rulesSchema = z.array(ruleSchema).max(12);
export type SegmentRule = z.infer<typeof ruleSchema>;

const CMP: Record<string, string> = { gte: ">=", lte: "<=", gt: ">", lt: "<", eq: "=" };

/** Validates untrusted JSON into a clean rule list; invalid rules are dropped (never thrown) so bad stored data cannot break pages. */
export function sanitizeRules(raw: unknown): SegmentRule[] {
  if (!Array.isArray(raw)) return [];
  const out: SegmentRule[] = [];
  for (const r of raw.slice(0, 12)) {
    const p = ruleSchema.safeParse(r);
    if (!p.success) continue;
    const def = FIELD_DEFS[p.data.field];
    if (!(def.ops as readonly string[]).includes(p.data.op)) continue;
    if (def.kind === "bool" && typeof p.data.value !== "boolean") continue;
    if (["money", "int", "days"].includes(def.kind) && p.data.op !== "never" && !(typeof p.data.value === "number" && p.data.value >= 0 && p.data.value < 2_147_483_647)) continue;
    if (["tag", "text", "country"].includes(def.kind) && !(typeof p.data.value === "string" && p.data.value.trim())) continue;
    out.push(p.data);
  }
  return out;
}

const EXPR = {
  spent: Prisma.sql`COALESCE(s.spent, 0)`,
  orders: Prisma.sql`COALESCE(s.orders, 0)`,
  aov: Prisma.sql`CASE WHEN COALESCE(s.paid_orders, 0) = 0 THEN 0 ELSE COALESCE(s.spent, 0) / s.paid_orders END`,
};

/** One rule -> SQL boolean fragment. Returns null for rules that cannot be expressed (already filtered by sanitizeRules). */
export function ruleToSql(rule: SegmentRule, now = new Date()): Prisma.Sql | null {
  const v = rule.value;
  switch (rule.field) {
    case "tags": {
      const tag = String(v).trim().toLowerCase();
      return rule.op === "not_has" ? Prisma.sql`NOT (${tag} = ANY(c."tags"))` : Prisma.sql`${tag} = ANY(c."tags")`;
    }
    case "spent":
    case "orders":
    case "aov": {
      const op = CMP[rule.op];
      if (!op) return null;
      return Prisma.sql`${EXPR[rule.field]} ${Prisma.raw(op)} ${Number(v)}`;
    }
    case "last_order_days": {
      if (rule.op === "never") return Prisma.sql`s.last_order IS NULL`;
      const cutoff = new Date(now.getTime() - Number(v) * 86_400_000);
      if (rule.op === "within") return Prisma.sql`s.last_order >= ${cutoff}`;
      if (rule.op === "older") return Prisma.sql`(s.last_order IS NULL OR s.last_order < ${cutoff})`;
      return null;
    }
    case "created_days": {
      const cutoff = new Date(now.getTime() - Number(v) * 86_400_000);
      if (rule.op === "within") return Prisma.sql`c."createdAt" >= ${cutoff}`;
      if (rule.op === "older") return Prisma.sql`c."createdAt" < ${cutoff}`;
      return null;
    }
    case "marketing":
      return Prisma.sql`c."marketingConsent" = ${v === true}`;
    case "country":
      return Prisma.sql`EXISTS (SELECT 1 FROM "Address" a WHERE a."customerId" = c.id AND UPPER(a."country") = ${String(v).trim().toUpperCase()})`;
    case "state":
      return Prisma.sql`EXISTS (SELECT 1 FROM "Address" a WHERE a."customerId" = c.id AND LOWER(a."state") = ${String(v).trim().toLowerCase()})`;
    case "email_domain": {
      const d = String(v).trim().toLowerCase().replace(/^@/, "");
      return Prisma.sql`LOWER(c."email") LIKE ${"%@" + d.replace(/[\\%_]/g, (m) => "\\" + m)}`;
    }
  }
}

/** Escapes LIKE wildcards in free-text search input. */
export const likeEscape = (s: string) => s.replace(/[\\%_]/g, (m) => "\\" + m);

/** Combined WHERE (without the keyword): all rules AND-ed plus optional free-text search. Always valid SQL. */
export function buildWhere(rules: SegmentRule[], q?: string, now = new Date()): Prisma.Sql {
  const parts: Prisma.Sql[] = [];
  for (const r of rules) {
    const s = ruleToSql(r, now);
    if (s) parts.push(s);
  }
  const term = (q ?? "").trim().slice(0, 80);
  if (term) {
    const like = `%${likeEscape(term.toLowerCase())}%`;
    parts.push(Prisma.sql`(LOWER(c."email") LIKE ${like} OR LOWER(COALESCE(c."name", '')) LIKE ${like} OR COALESCE(c."phone", '') LIKE ${like})`);
  }
  return parts.length ? Prisma.join(parts, " AND ") : Prisma.sql`TRUE`;
}

export function describeRule(r: SegmentRule, currencyDigits = 2): string {
  const def = FIELD_DEFS[r.field];
  const op = OP_LABELS[r.op] ?? r.op;
  if (r.op === "never") return `${def.label}: ${op}`;
  const val = def.kind === "money" ? (Number(r.value) / 10 ** currencyDigits).toFixed(currencyDigits) : def.kind === "bool" ? (r.value ? "yes" : "no") : String(r.value);
  return `${def.label} ${op} ${val}`;
}
