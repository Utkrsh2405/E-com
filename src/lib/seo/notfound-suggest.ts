/** Redirect-target suggestions for 404 paths (pure). */

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

const lastSegment = (p: string) => decodeSafe(p.split("/").filter(Boolean).pop() ?? "").toLowerCase();
function decodeSafe(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/** Best candidate path whose last segment is >= minSimilarity similar to the missing path's last segment. */
export function suggestTarget(missing: string, candidates: string[], minSimilarity = 0.6): string | null {
  const seg = lastSegment(missing);
  if (!seg) return null;
  let best: { path: string; score: number } | null = null;
  for (const c of candidates) {
    const cs = lastSegment(c);
    if (!cs) continue;
    const score = 1 - levenshtein(seg, cs) / Math.max(seg.length, cs.length);
    if (score >= minSimilarity && (!best || score > best.score)) best = { path: c, score };
  }
  return best?.path ?? null;
}
