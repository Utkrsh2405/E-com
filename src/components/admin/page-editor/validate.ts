import { getBlockDef, type Block } from "@/components/blocks/registry";

const cache = new WeakMap<Block, string[]>();

/** Client-side validation with the same zod schema the server uses. Cached per (immutable) block object. */
export function blockIssues(block: Block): string[] {
  const hit = cache.get(block);
  if (hit) return hit;
  const def = getBlockDef(block.type);
  let out: string[];
  if (!def) out = [`Unknown block type "${block.type}"`];
  else {
    const r = def.schema.safeParse(block.props);
    out = r.success ? [] : r.error.issues.slice(0, 6).map((i) => `${i.path.join(".") || "props"}: ${i.message}`);
  }
  cache.set(block, out);
  return out;
}

/**
 * Server errors look like "Hero banner #2: image.url - message; Heading #3.1: text - ..." where #3.1 is the 1-based path
 * (top-level number, then child numbers). Returns messages keyed by that path ("3.1").
 */
export function parseServerErrors(error: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const part of error.split(/;s+/)) {
    const m = /#(d+(?:.d+)*):s*(.*)$/.exec(part);
    if (!m) continue;
    out.set(m[1], [...(out.get(m[1]) ?? []), m[2]]);
  }
  return out;
}

/** Block at a 1-based path such as "3.1" (third top-level block, its first child). */
export function blockAtPath(tree: readonly Block[], path: string): Block | null {
  let list: readonly Block[] = tree;
  let cur: Block | null = null;
  for (const part of path.split(".")) {
    const i = Number(part) - 1;
    cur = list[i] ?? null;
    if (!cur) return null;
    list = cur.children ?? [];
  }
  return cur;
}
