// Pure helpers for the command palette (unit-tested).

/** Subsequence fuzzy score: -1 = no match; higher is better. Rewards prefix, word starts and consecutive runs. */
export function fuzzyScore(query: string, text: string): number {
  const q = query.toLowerCase().replace(/\s+/g, "");
  const t = text.toLowerCase();
  if (!q) return 0;
  const idx = t.indexOf(q);
  if (idx === 0) return 1000 - t.length;
  if (idx > 0) return 800 - idx - t.length / 10;
  let score = 0;
  let ti = 0;
  let run = 0;
  for (const ch of q) {
    const found = t.indexOf(ch, ti);
    if (found === -1) return -1;
    const boundary = found === 0 || /[\s/_-]/.test(t[found - 1]);
    run = found === ti ? run + 1 : 0;
    score += 10 + (boundary ? 15 : 0) + run * 8 - Math.min(found - ti, 10);
    ti = found + 1;
  }
  return Math.max(1, score);
}

export type Rankable = { title: string; keywords?: string };

/** Filters + ranks items by title (with keywords as a weaker signal). Stable for equal scores. */
export function rank<T extends Rankable>(query: string, items: T[], limit = 12): T[] {
  const q = query.trim();
  if (!q) return items.slice(0, limit);
  return items
    .map((item, i) => {
      const a = fuzzyScore(q, item.title);
      const b = item.keywords ? fuzzyScore(q, item.keywords) * 0.5 : -1;
      return { item, i, s: Math.max(a, b) };
    })
    .filter((x) => x.s >= 0)
    .sort((x, y) => y.s - x.s || x.i - y.i)
    .slice(0, limit)
    .map((x) => x.item);
}

export type RecentItem = { title: string; href: string };
export const RECENT_KEY = "admin-palette-recent";

/** Adds to the front, dedupes by href, caps length. Hrefs must be same-site admin paths. */
export function pushRecent(list: RecentItem[], item: RecentItem, max = 6): RecentItem[] {
  if (!isAdminHref(item.href)) return list;
  return [item, ...list.filter((r) => r.href !== item.href)].slice(0, max);
}

export function parseRecent(raw: string | null): RecentItem[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw) as unknown;
    if (!Array.isArray(v)) return [];
    return v.filter((r): r is RecentItem => !!r && typeof r.title === "string" && typeof r.href === "string" && isAdminHref(r.href)).slice(0, 6);
  } catch {
    return [];
  }
}

/** Only in-app /admin paths may be navigated to from stored/remote data (blocks javascript:, //host, external). */
export function isAdminHref(h: string): boolean {
  return /^\/admin(\/[A-Za-z0-9._~%/-]*)?(\?[A-Za-z0-9._~%&=+-]*)?$/.test(h) && !h.includes("//");
}

/** Chord navigation map for "g then <key>". */
export const CHORDS: Record<string, { href: string; label: string }> = {
  d: { href: "/admin/dashboard", label: "Dashboard" },
  p: { href: "/admin/products", label: "Products" },
  o: { href: "/admin/orders", label: "Orders" },
  c: { href: "/admin/customers", label: "Customers" },
  i: { href: "/admin/inventory", label: "Inventory" },
  s: { href: "/admin/settings/store", label: "Store settings" },
};

/** True when the keyboard event target is somewhere the user is typing. */
export function isTypingTarget(el: EventTarget | null): boolean {
  const e = el as HTMLElement | null;
  if (!e || !e.tagName) return false;
  return e.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(e.tagName);
}
