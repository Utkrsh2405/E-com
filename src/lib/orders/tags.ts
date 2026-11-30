/** Normalises a comma/newline separated tag string (or array) into unique, lowercase, safe tags. */
export function normalizeTags(input: string | string[] | null | undefined, maxTags = 20, maxLen = 30): string[] {
  const parts = Array.isArray(input) ? input : String(input ?? "").split(/[,\n]/);
  const out: string[] = [];
  for (const p of parts) {
    const t = p.trim().toLowerCase().replace(/[^a-z0-9 _:.-]/g, "").replace(/\s+/g, " ").slice(0, maxLen).trim();
    if (t && !out.includes(t)) out.push(t);
    if (out.length >= maxTags) break;
  }
  return out;
}
