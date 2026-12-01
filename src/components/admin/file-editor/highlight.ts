import type { Lang } from "./language";

/** Files above this size are shown without highlighting to keep typing responsive. */
export const MAX_HIGHLIGHT_CHARS = 120_000;

type Rule = [cls: string, re: string];

const JS_KW =
  "break|case|catch|class|const|continue|debugger|default|delete|do|else|enum|export|extends|finally|for|from|function|if|implements|import|in|instanceof|interface|let|new|of|return|satisfies|static|super|switch|this|throw|try|type|typeof|var|void|while|with|yield|async|await|as|readonly|public|private|protected|abstract|declare|namespace|keyof|infer|is";
const JS_LIT = "true|false|null|undefined|NaN|Infinity";

const RULES: Record<Exclude<Lang, "plain">, Rule[]> = {
  ts: [
    ["com", "/\\*[\\s\\S]*?(?:\\*/|$)"],
    ["com", "//[^\\n]*"],
    ["str", "`(?:\\\\[\\s\\S]|[^`\\\\])*(?:`|$)"],
    // Unterminated quotes are not strings (an apostrophe in JSX text such as "Don't" must not swallow the line).
    ["str", '"(?:\\\\.|[^"\\\\\\n])*"'],
    ["str", "'(?:\\\\.|[^'\\\\\\n])*'"],
    ["tag", "(?<![\\w$)\\]])</?[A-Za-z][\\w.]*"],
    ["num", "\\b(?:0[xX][\\da-fA-F_]+|\\d[\\d_]*\\.?\\d*(?:[eE][+-]?\\d+)?)n?\\b"],
    ["lit", `\\b(?:${JS_LIT})\\b`],
    ["kw", `\\b(?:${JS_KW})\\b`],
    ["fn", "[A-Za-z_$][\\w$]*(?=\\s*(?:<[^<>\\n]*>)?\\()"],
    ["ty", "\\b[A-Z][\\w$]*"],
  ],
  css: [
    ["com", "/\\*[\\s\\S]*?(?:\\*/|$)"],
    ["str", '"(?:\\\\.|[^"\\\\\\n])*(?:"|$)'],
    ["str", "'(?:\\\\.|[^'\\\\\\n])*(?:'|$)"],
    ["kw", "@[\\w-]+"],
    ["num", "#[0-9a-fA-F]{3,8}\\b"],
    ["fn", "--[\\w-]+"],
    ["num", "-?\\b\\d*\\.?\\d+(?:px|rem|em|%|vh|vw|dvh|ms|s|deg|fr|ch)?\\b"],
    ["attr", "[A-Za-z-]+(?=\\s*:(?!:))"],
    ["tag", "[.#][A-Za-z_][\\w-]*"],
  ],
  json: [
    ["attr", '"(?:\\\\.|[^"\\\\\\n])*"(?=\\s*:)'],
    ["str", '"(?:\\\\.|[^"\\\\\\n])*(?:"|$)'],
    ["num", "-?\\b\\d+\\.?\\d*(?:[eE][+-]?\\d+)?\\b"],
    ["kw", "\\b(?:true|false|null)\\b"],
  ],
  html: [
    ["com", "<!--[\\s\\S]*?(?:-->|$)"],
    ["str", '"[^"]*(?:"|$)'],
    ["str", "'[^']*(?:'|$)"],
    ["tag", "</?[A-Za-z][\\w:-]*|/?>"],
    ["attr", "[\\w:@.-]+(?==)"],
  ],
  md: [
    ["kw", "^#{1,6}[ \\t].*"],
    ["com", "^```.*"],
    ["str", "`[^`\\n]+`"],
    ["fn", "\\*\\*[^*\\n]+\\*\\*"],
    ["tag", "\\[[^\\]\\n]*\\]\\([^)\\n]*\\)"],
    ["num", "^[ \\t]*(?:[-*+]|\\d+\\.)[ \\t]"],
  ],
};

const compiled = new Map<string, { re: RegExp; classes: string[] }>();
function compile(lang: Exclude<Lang, "plain">) {
  let c = compiled.get(lang);
  if (!c) {
    const rules = RULES[lang];
    c = { re: new RegExp(rules.map((r) => `(${r[1]})`).join("|"), lang === "md" ? "gm" : "g"), classes: rules.map((r) => r[0]) };
    compiled.set(lang, c);
  }
  return c;
}

const ESC: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;" };
const esc = (s: string) => s.replace(/[&<>]/g, (c) => ESC[c]);

/**
 * Tokenize `code` and return one HTML string per source line (tokens spanning lines are split per line),
 * so a highlight layer can render each line as its own block. Text is always HTML-escaped.
 */
export function highlightLines(code: string, lang: Lang): string[] {
  const lines: string[] = [];
  let cur = "";
  const emit = (text: string, cls?: string) => {
    const parts = text.split("\n");
    parts.forEach((p, i) => {
      if (i > 0) {
        lines.push(cur);
        cur = "";
      }
      if (p) cur += cls ? `<span class="fe-${cls}">${esc(p)}</span>` : esc(p);
    });
  };
  if (lang === "plain" || code.length > MAX_HIGHLIGHT_CHARS) {
    emit(code);
  } else {
    const { re, classes } = compile(lang);
    re.lastIndex = 0;
    let last = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(code))) {
      if (m[0] === "") {
        re.lastIndex++;
        continue;
      }
      if (m.index > last) emit(code.slice(last, m.index));
      let gi = 1;
      while (m[gi] === undefined) gi++;
      emit(m[0], classes[gi - 1]);
      last = m.index + m[0].length;
    }
    if (last < code.length) emit(code.slice(last));
  }
  lines.push(cur);
  return lines;
}

export const HIGHLIGHT_CSS = `
.fe-kw{color:#a626a4}.fe-str{color:#0a7a3b}.fe-com{color:#6b7280;font-style:italic}.fe-num{color:#b45309}
.fe-lit{color:#b45309}.fe-fn{color:#1d4ed8}.fe-ty{color:#0e7490}.fe-tag{color:#be123c}.fe-attr{color:#7c3aed}
@media (prefers-color-scheme:dark){
.fe-kw{color:#d19cf0}.fe-str{color:#86e0a3}.fe-com{color:#8b93a1}.fe-num{color:#f5b971}
.fe-lit{color:#f5b971}.fe-fn{color:#7cb4ff}.fe-ty{color:#67d3e6}.fe-tag{color:#ff8fa8}.fe-attr{color:#b9a2ff}}
`;
