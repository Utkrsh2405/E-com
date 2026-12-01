/** Pure markdown insertion for the inline mini toolbar (Bold, Italic, Link, Bullet list). */
export type MdEdit = { text: string; start: number; end: number };
export type MdTool = "bold" | "italic" | "link" | "bullet";

function wrap(text: string, s: number, e: number, before: string, after: string, placeholder: string): MdEdit {
  const sel = text.slice(s, e) || placeholder;
  const out = text.slice(0, s) + before + sel + after + text.slice(e);
  return { text: out, start: s + before.length, end: s + before.length + sel.length };
}

export function applyMarkdown(tool: MdTool, text: string, s: number, e: number, max = Infinity): MdEdit | null {
  const a = Math.max(0, Math.min(s, e, text.length));
  const b = Math.max(0, Math.min(Math.max(s, e), text.length));
  let r: MdEdit;
  if (tool === "bold") r = wrap(text, a, b, "**", "**", "bold text");
  else if (tool === "italic") r = wrap(text, a, b, "*", "*", "italic text");
  else if (tool === "link") {
    const w = wrap(text, a, b, "[", "](https://)", "link text");
    // Select the address so the person can paste or type it straight away.
    const urlStart = w.end + 2;
    r = { text: w.text, start: urlStart, end: urlStart + "https://".length };
  } else {
    const lineStart = text.lastIndexOf("\n", a - 1) + 1;
    let lineEnd = text.indexOf("\n", b);
    if (lineEnd === -1) lineEnd = text.length;
    const body = text
      .slice(lineStart, lineEnd)
      .split("\n")
      .map((l) => "- " + l)
      .join("\n");
    r = { text: text.slice(0, lineStart) + body + text.slice(lineEnd), start: lineStart, end: lineStart + body.length };
  }
  return r.text.length > max ? null : r;
}
