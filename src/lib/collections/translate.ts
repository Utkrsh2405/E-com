import type { Prisma } from "@/generated/prisma/client";
import { FIELD_META, type Condition, type RuleSet } from "./rules";

export type W = Prisma.ProductWhereInput;
type StrFilter = Prisma.StringFilter;

function strFilter(op: Condition["op"], value: string): StrFilter | null {
  switch (op) {
    case "eq": return { equals: value, mode: "insensitive" };
    case "contains": return { contains: value, mode: "insensitive" };
    case "starts_with": return { startsWith: value, mode: "insensitive" };
    default: return null;
  }
}

function num(c: Condition): number {
  return typeof c.value === "number" ? c.value : Number(c.value);
}

function numFilter(op: Condition["op"], n: number) {
  return op === "gt" ? { gt: n } : op === "lt" ? { lt: n } : { equals: n };
}

/** Translate ONE condition into a Prisma where. Pure; returns null for an unusable condition. */
export function translateCondition(c: Condition): W | null {
  const meta = FIELD_META[c.field];
  if (!meta.ops.includes(c.op)) return null;
  const text = typeof c.value === "string" ? c.value.trim() : String(c.value ?? "");

  switch (c.field) {
    case "title": {
      if (!text) return null;
      if (c.op === "neq") return { NOT: { title: { equals: text, mode: "insensitive" } } };
      if (c.op === "not_contains") return { NOT: { title: { contains: text, mode: "insensitive" } } };
      const f = strFilter(c.op, text);
      return f ? { title: f } : null;
    }
    case "vendor":
    case "type": {
      const col = c.field === "vendor" ? "vendor" : "productType";
      if (c.op === "is_set") return { AND: [{ [col]: { not: null } }, { NOT: { [col]: "" } }] } as W;
      if (c.op === "is_not_set") return { OR: [{ [col]: null }, { [col]: "" }] } as W;
      if (!text) return null;
      if (c.op === "neq") return { OR: [{ [col]: null }, { NOT: { [col]: { equals: text, mode: "insensitive" } } }] } as W;
      if (c.op === "not_contains") return { OR: [{ [col]: null }, { NOT: { [col]: { contains: text, mode: "insensitive" } } }] } as W;
      const f = strFilter(c.op, text);
      return f ? ({ [col]: f } as W) : null;
    }
    case "tag": {
      if (c.op === "is_set") return { tags: { isEmpty: false } };
      if (c.op === "is_not_set") return { tags: { isEmpty: true } };
      if (!text) return null;
      return c.op === "neq" ? { NOT: { tags: { has: text } } } : { tags: { has: text } };
    }
    case "price":
    case "compare_price": {
      const col = c.field === "price" ? "pricePaise" : "comparePaise";
      if (c.op === "is_set") return { variants: { some: { comparePaise: { not: null } } } };
      if (c.op === "is_not_set") return { variants: { every: { comparePaise: null } } };
      const n = num(c);
      if (!Number.isFinite(n)) return null;
      return { variants: { some: { [col]: numFilter(c.op, n) } } } as W;
    }
    case "stock": {
      const n = num(c);
      if (!Number.isFinite(n)) return null;
      if (c.op === "gt") return { variants: { some: { stock: { gt: n } } } };
      // "all variants below / equal": require at least one variant so empty products do not match
      return { AND: [{ variants: { some: {} } }, { variants: { every: { stock: numFilter(c.op, n) } } }] };
    }
    case "weight": {
      const n = num(c);
      return Number.isFinite(n) ? { weightGrams: numFilter(c.op, n) } : null;
    }
    case "created": {
      const d = new Date(String(c.value));
      if (Number.isNaN(d.getTime())) return null;
      return { createdAt: c.op === "gt" ? { gt: d } : { lt: d } };
    }
    case "variant_option": {
      if (!text) return null;
      const f = strFilter(c.op === "neq" ? "eq" : c.op, text);
      if (!f) return null;
      const any: Prisma.ProductVariantWhereInput = { OR: [{ option1: f }, { option2: f }, { option3: f }] };
      return c.op === "neq" ? { variants: { none: any } } : { variants: { some: any } };
    }
  }
}

/**
 * Translate a rule set into a Prisma where (no raw SQL). Invalid conditions are dropped; if none remain
 * (or the set is invalid) the result is `null`, meaning "match nothing" - never "match everything".
 */
export function translateRules(rules: RuleSet | null): W | null {
  if (!rules) return null;
  const parts = rules.conditions.map(translateCondition).filter((w): w is W => w !== null);
  if (!parts.length) return null;
  return rules.match === "any" ? { OR: parts } : { AND: parts };
}

