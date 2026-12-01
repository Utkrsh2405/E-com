/** Pure text-editing helpers for the code surface (indent, auto-indent, bracket pairing). */

export type Edit = { start: number; end: number; text: string; selStart: number; selEnd: number };

export const INDENT = "  ";
const PAIRS: Record<string, string> = { "(": ")", "[": "]", "{": "}", '"': '"', "'": "'", "`": "`" };
const CLOSERS = ")]}";
const isWord = (c: string | undefined) => !!c && /[\w$]/.test(c);

const lineStartOf = (v: string, i: number) => v.lastIndexOf("\n", i - 1) + 1;
const lineEndOf = (v: string, i: number) => {
  const n = v.indexOf("\n", i);
  return n === -1 ? v.length : n;
};

export function tabEdit(v: string, s: number, e: number, shift: boolean): Edit | null {
  const multi = v.slice(s, e).includes("\n");
  if (!shift && !multi) return { start: s, end: e, text: INDENT, selStart: s + INDENT.length, selEnd: s + INDENT.length };
  const ls = lineStartOf(v, s);
  // A selection ending exactly at a line start does not include that last line.
  const endRef = e > s && v[e - 1] === "\n" ? e - 1 : e;
  const le = lineEndOf(v, endRef);
  const lines = v.slice(ls, le).split("\n");
  let firstDelta = 0;
  let total = 0;
  const out = lines.map((l, i) => {
    if (!shift) {
      if (i === 0) firstDelta = INDENT.length;
      total += INDENT.length;
      return INDENT + l;
    }
    const m = /^(?: {1,2}|\t)/.exec(l);
    const r = m ? m[0].length : 0;
    if (i === 0) firstDelta = -r;
    total -= r;
    return l.slice(r);
  });
  const text = out.join("\n");
  const selStart = Math.max(ls, s + (shift ? Math.max(firstDelta, -(s - ls)) : firstDelta));
  const selEnd = Math.max(selStart, e + total);
  return { start: ls, end: le, text, selStart, selEnd };
}

export function enterEdit(v: string, s: number, e: number): Edit {
  const ls = lineStartOf(v, s);
  const indent = /^[ \t]*/.exec(v.slice(ls, s))![0];
  const prev = v[s - 1];
  const next = v[e];
  if (prev && "{([".includes(prev)) {
    const inner = indent + INDENT;
    if (next && PAIRS[prev] === next) {
      return { start: s, end: e, text: "\n" + inner + "\n" + indent, selStart: s + 1 + inner.length, selEnd: s + 1 + inner.length };
    }
    return { start: s, end: e, text: "\n" + inner, selStart: s + 1 + inner.length, selEnd: s + 1 + inner.length };
  }
  const pos = s + 1 + indent.length;
  return { start: s, end: e, text: "\n" + indent, selStart: pos, selEnd: pos };
}

/** Returns an edit for a typed bracket/quote, or null to let the browser type it normally. */
export function pairEdit(v: string, s: number, e: number, key: string): Edit | null {
  const close = PAIRS[key];
  if (s !== e) {
    if (!close) return null;
    return { start: s, end: e, text: key + v.slice(s, e) + close, selStart: s + 1, selEnd: e + 1 };
  }
  const isCloser = CLOSERS.includes(key) || key === '"' || key === "'" || key === "`";
  if (isCloser && v[s] === key) return { start: s, end: s, text: "", selStart: s + 1, selEnd: s + 1 };
  if (!close) return null;
  const quote = key === '"' || key === "'" || key === "`";
  if (quote && isWord(v[s - 1])) return null;
  const next = v[s];
  if (next !== undefined && !/[\s)\]},;:.>]/.test(next)) return null;
  return { start: s, end: s, text: key + close, selStart: s + 1, selEnd: s + 1 };
}

export function backspaceEdit(v: string, s: number, e: number): Edit | null {
  if (s !== e || s === 0) return null;
  const a = v[s - 1];
  if (PAIRS[a] && PAIRS[a] === v[s]) return { start: s - 1, end: s + 1, text: "", selStart: s - 1, selEnd: s - 1 };
  return null;
}

export function posToLineCol(v: string, pos: number) {
  let line = 1;
  let i = -1;
  while ((i = v.indexOf("\n", i + 1)) !== -1 && i < pos) line++;
  return { line, col: pos - lineStartOf(v, pos) + 1 };
}

export function lineColToPos(v: string, line: number, col = 1) {
  let pos = 0;
  for (let l = 1; l < line; l++) {
    const n = v.indexOf("\n", pos);
    if (n === -1) return v.length;
    pos = n + 1;
  }
  return Math.min(pos + Math.max(0, col - 1), lineEndOf(v, pos));
}
