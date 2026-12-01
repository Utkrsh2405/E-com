import type { CollectionSort } from "./rules";

/** Pure helpers: collection ordering, pinning, paste-parsing and bulk-add planning. */

export type SortItem = {
  id: string;
  title: string;
  createdAt: number; // epoch ms
  minPricePaise: number;
  sold: number;
  position: number; // manual order
};

const cmpStr = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: "base", numeric: true });

/** Stable sort; pinned ids (in pin order) always lead, then the chosen sort, ties broken by manual position then id. */
export function sortItems(items: SortItem[], sort: CollectionSort, pinned: string[] = []): SortItem[] {
  const byId = new Map(items.map((i) => [i.id, i]));
  const head: SortItem[] = [];
  const pinnedSet = new Set<string>();
  for (const id of pinned) {
    const it = byId.get(id);
    if (it && !pinnedSet.has(id)) {
      head.push(it);
      pinnedSet.add(id);
    }
  }
  const rest = items.filter((i) => !pinnedSet.has(i.id));
  const primary: Record<CollectionSort, (a: SortItem, b: SortItem) => number> = {
    manual: (a, b) => a.position - b.position,
    "best-selling": (a, b) => b.sold - a.sold,
    newest: (a, b) => b.createdAt - a.createdAt,
    "price-asc": (a, b) => a.minPricePaise - b.minPricePaise,
    "price-desc": (a, b) => b.minPricePaise - a.minPricePaise,
    "alpha-asc": (a, b) => cmpStr(a.title, b.title),
    "alpha-desc": (a, b) => cmpStr(b.title, a.title),
  };
  rest.sort((a, b) => primary[sort](a, b) || a.position - b.position || (a.id < b.id ? -1 : 1));
  return [...head, ...rest];
}

export const MAX_PASTE_LINES = 1000;

/** One token per line (commas/semicolons/tabs also split). Trimmed, case-insensitively de-duplicated, capped. */
export function parsePasteLines(text: string): { tokens: string[]; duplicates: string[]; truncated: boolean } {
  const seen = new Set<string>();
  const tokens: string[] = [];
  const duplicates: string[] = [];
  let truncated = false;
  for (const raw of text.split(/[\r\n,;\t]+/)) {
    const t = raw.trim().replace(/^["']|["']$/g, "").trim();
    if (!t || t.length > 200) continue;
    const k = t.toLowerCase();
    if (seen.has(k)) {
      duplicates.push(t);
      continue;
    }
    if (tokens.length >= MAX_PASTE_LINES) {
      truncated = true;
      break;
    }
    seen.add(k);
    tokens.push(t);
  }
  return { tokens, duplicates, truncated };
}

export type BulkAddReport = {
  /** product ids to insert (unique, not already in the collection), in request order */
  toAdd: string[];
  alreadyIn: string[];
  notFound: string[];
  /** tokens that resolved to a product already matched by an earlier token */
  duplicates: string[];
};

/**
 * Plan a bulk add. `resolve` maps a lower-cased token (SKU or slug) to a product id.
 * Dedupes both repeated tokens and different tokens (e.g. two SKUs) that resolve to the same product.
 */
export function planBulkAdd(tokens: string[], resolve: Map<string, string>, existing: Set<string>): BulkAddReport {
  const toAdd: string[] = [];
  const alreadyIn: string[] = [];
  const notFound: string[] = [];
  const duplicates: string[] = [];
  const seen = new Set<string>();
  for (const t of tokens) {
    const id = resolve.get(t.toLowerCase());
    if (!id) {
      notFound.push(t);
    } else if (seen.has(id)) {
      duplicates.push(t);
    } else if (existing.has(id)) {
      seen.add(id);
      alreadyIn.push(t);
    } else {
      seen.add(id);
      toAdd.push(id);
    }
  }
  return { toAdd, alreadyIn, notFound, duplicates };
}

/** Plan an ids-based add (picker): drops duplicates, already-present ids and unknown ids. */
export function planIdAdd(ids: string[], valid: Set<string>, existing: Set<string>) {
  const seen = new Set<string>();
  const toAdd: string[] = [];
  let alreadyIn = 0;
  let unknown = 0;
  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    if (!valid.has(id)) unknown++;
    else if (existing.has(id)) alreadyIn++;
    else toAdd.push(id);
  }
  return { toAdd, alreadyIn, unknown };
}

/**
 * Validate a client-sent manual order against the real membership: result contains every current member exactly once
 * (unknown ids dropped, missing ids appended in their existing order) - the client can never add/remove products via reorder.
 */
export function reconcileOrder(requested: string[], current: string[]): string[] {
  const cur = new Set(current);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const id of requested) {
    if (cur.has(id) && !seen.has(id)) {
      out.push(id);
      seen.add(id);
    }
  }
  for (const id of current) if (!seen.has(id)) out.push(id);
  return out;
}

/** Move id to a new index in a list (returns a new array). */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || from >= list.length) return list;
  const n = [...list];
  const [it] = n.splice(from, 1);
  n.splice(Math.max(0, Math.min(to, n.length)), 0, it);
  return n;
}
