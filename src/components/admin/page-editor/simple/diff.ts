import { flatten, type Block } from "@/components/blocks/tree";

export type ChangeSummary = { added: number; removed: number; edited: number; same: boolean };

const sig = (b: Block) => JSON.stringify([b.type, b.props]);

/** Sections added / removed / edited between the published tree and the current one (matched by block id). Pure. */
export function summarizeChanges(published: readonly Block[] | null, current: readonly Block[]): ChangeSummary {
  const a = new Map(flatten(published ?? []).map((b) => [b.id, b]));
  const b = new Map(flatten(current).map((x) => [x.id, x]));
  let added = 0;
  let removed = 0;
  let edited = 0;
  for (const [id, blk] of b) {
    const old = a.get(id);
    if (!old) added++;
    else if (sig(old) !== sig(blk)) edited++;
  }
  for (const id of a.keys()) if (!b.has(id)) removed++;
  const orderA = [...a.keys()].filter((i) => b.has(i)).join();
  const orderB = [...b.keys()].filter((i) => a.has(i)).join();
  return { added, removed, edited, same: !added && !removed && !edited && orderA === orderB };
}

export function describeSummary(s: ChangeSummary, hasPublished: boolean): string[] {
  if (!hasPublished) return ["This will be the first live version of the page."];
  if (s.same) return ["Nothing has changed since the live version."];
  const out: string[] = [];
  const n = (k: number, w: string) => `${k} section${k === 1 ? "" : "s"} ${w}`;
  if (s.added) out.push(n(s.added, "added"));
  if (s.removed) out.push(n(s.removed, "removed"));
  if (s.edited) out.push(n(s.edited, "edited"));
  if (!out.length) out.push("Sections were moved around");
  return out;
}

export function timeAgo(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (!Number.isFinite(s)) return "";
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} minute${m === 1 ? "" : "s"} ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hour${h === 1 ? "" : "s"} ago`;
  const d = Math.round(h / 24);
  return `${d} day${d === 1 ? "" : "s"} ago`;
}
