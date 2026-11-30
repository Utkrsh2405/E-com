/** Tag normalization shared by the editor (client) and Server Actions. Pure. */
export const MAX_TAGS = 50;
export const MAX_TAG_LENGTH = 40;

export function normalizeTag(input: string): string {
  return input
    .replace(/[<>\u0000-\u001f\u007f]/g, " ")
    .replace(/,/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_TAG_LENGTH)
    .trim();
}

/** Trim, collapse whitespace, drop empties, dedupe case-insensitively (first casing wins), cap count. */
export function normalizeTags(list: readonly string[], max = MAX_TAGS): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    const t = normalizeTag(String(raw));
    if (!t) continue;
    const k = t.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(t);
    if (out.length >= max) break;
  }
  return out;
}

/** Split pasted text ("a, b\nc") into tags. */
export function parseTagInput(text: string): string[] {
  return normalizeTags(text.split(/[,\n;]+/));
}

export function addTags(current: readonly string[], add: readonly string[]): string[] {
  return normalizeTags([...current, ...add]);
}

export function removeTags(current: readonly string[], remove: readonly string[]): string[] {
  const drop = new Set(remove.map((t) => normalizeTag(t).toLowerCase()));
  return current.filter((t) => !drop.has(t.toLowerCase()));
}
