import { friendlyName } from "@/components/blocks/simple-meta";
import type { Block } from "@/components/blocks/tree";

/** Friendly section name for any block type: never a raw type name. */
export function niceName(type: string): string {
  if (type === "CustomCode") return "Custom code";
  return friendlyName(type, type.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase()));
}

const TEXT_PROPS = ["heading", "headline", "title", "text", "content", "body", "subheading", "caption", "label", "message"] as const;
const MAX = 64;

const clean = (v: unknown): string => (typeof v === "string" ? v.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim() : "");
const clip = (s: string, n = MAX) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/** One-line preview of a section's text (plain text only, no markup), or "" when it has none. */
export function outlineText(b: Pick<Block, "type" | "props">): string {
  const p = b.props ?? {};
  for (const k of TEXT_PROPS) {
    const s = clean(p[k]);
    if (s) return clip(s);
  }
  if (Array.isArray(p.items)) {
    for (const it of p.items) {
      if (!it || typeof it !== "object") continue;
      const o = it as Record<string, unknown>;
      for (const k of ["quote", "question", "title", "heading", "text", "name"]) {
        const s = clean(o[k]);
        if (s) return clip(s);
      }
    }
  }
  return "";
}

export type OutlineRow = { id: string; index: number; name: string; preview: string; nested: number; type: string };

/** Number of blocks nested anywhere below `b`. */
export function nestedCount(b: Block): number {
  let n = 0;
  for (const c of b.children ?? []) n += 1 + nestedCount(c);
  return n;
}

/** Rows for the Sections rail: one per top-level block. */
export function buildOutline(blocks: readonly Block[]): OutlineRow[] {
  return blocks.map((b, index) => ({ id: b.id, index, type: b.type, name: niceName(b.type), preview: outlineText(b), nested: nestedCount(b) }));
}

/** Case-insensitive match of a query against a name/description. Empty query matches everything. */
export function matchesQuery(query: string, ...fields: string[]): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return q.split(/\s+/).every((w) => fields.some((f) => f.toLowerCase().includes(w)));
}
