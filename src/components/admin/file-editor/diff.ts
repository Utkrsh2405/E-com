export type DiffRow = { type: "eq" | "add" | "del"; text: string; oldNo?: number; newNo?: number };

const MAX_CELLS = 4_000_000;

/** Line diff (common prefix/suffix trimmed, LCS on the middle). Falls back to replace-all when the middle is huge. */
export function diffLines(oldText: string, newText: string): DiffRow[] {
  const a = oldText.split("\n");
  const b = newText.split("\n");
  let s = 0;
  while (s < a.length && s < b.length && a[s] === b[s]) s++;
  let ea = a.length;
  let eb = b.length;
  while (ea > s && eb > s && a[ea - 1] === b[eb - 1]) {
    ea--;
    eb--;
  }
  const rows: DiffRow[] = [];
  for (let i = 0; i < s; i++) rows.push({ type: "eq", text: a[i], oldNo: i + 1, newNo: i + 1 });
  const am = a.slice(s, ea);
  const bm = b.slice(s, eb);
  const n = am.length;
  const m = bm.length;
  if (n * m > MAX_CELLS || n === 0 || m === 0) {
    am.forEach((t, i) => rows.push({ type: "del", text: t, oldNo: s + i + 1 }));
    bm.forEach((t, i) => rows.push({ type: "add", text: t, newNo: s + i + 1 }));
  } else {
    const w = m + 1;
    const dp = new Uint32Array((n + 1) * w);
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        dp[i * w + j] = am[i] === bm[j] ? dp[(i + 1) * w + j + 1] + 1 : Math.max(dp[(i + 1) * w + j], dp[i * w + j + 1]);
      }
    }
    let i = 0;
    let j = 0;
    while (i < n || j < m) {
      if (i < n && j < m && am[i] === bm[j]) {
        rows.push({ type: "eq", text: am[i], oldNo: s + i + 1, newNo: s + j + 1 });
        i++;
        j++;
      } else if (j < m && (i === n || dp[i * w + j + 1] >= dp[(i + 1) * w + j])) {
        rows.push({ type: "add", text: bm[j], newNo: s + j + 1 });
        j++;
      } else {
        rows.push({ type: "del", text: am[i], oldNo: s + i + 1 });
        i++;
      }
    }
  }
  for (let k = 0; k < a.length - ea; k++) rows.push({ type: "eq", text: a[ea + k], oldNo: ea + k + 1, newNo: eb + k + 1 });
  return rows;
}

export function diffStats(rows: DiffRow[]) {
  let add = 0;
  let del = 0;
  for (const r of rows) {
    if (r.type === "add") add++;
    else if (r.type === "del") del++;
  }
  return { add, del };
}

export type DiffItem = DiffRow | { type: "gap"; count: number };

/** Keep only changed rows with `ctx` lines of context; collapsed runs become gap items. */
export function collapseContext(rows: DiffRow[], ctx = 3): DiffItem[] {
  const keep = new Uint8Array(rows.length);
  rows.forEach((r, i) => {
    if (r.type === "eq") return;
    for (let k = Math.max(0, i - ctx); k <= Math.min(rows.length - 1, i + ctx); k++) keep[k] = 1;
  });
  const out: DiffItem[] = [];
  let gap = 0;
  rows.forEach((r, i) => {
    if (keep[i]) {
      if (gap) out.push({ type: "gap", count: gap });
      gap = 0;
      out.push(r);
    } else gap++;
  });
  if (gap) out.push({ type: "gap", count: gap });
  return out;
}
