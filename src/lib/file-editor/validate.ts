import path from "node:path";
import type { SyntaxIssue } from "./constants";

export type ValidationResult = { ok: boolean; errors: SyntaxIssue[]; warnings: string[] };

const MAX_ERRORS = 10;

/** Balanced-braces / strings / comments sanity check for CSS. Not a parser. */
export function checkCss(src: string): SyntaxIssue[] {
  const errors: SyntaxIssue[] = [];
  let line = 1;
  let col = 1;
  const stack: { ch: string; line: number; col: number }[] = [];
  const pairs: Record<string, string> = { "}": "{", ")": "(", "]": "[" };
  let i = 0;
  const adv = (n = 1) => {
    for (let k = 0; k < n; k++) {
      if (src[i] === "\n") {
        line++;
        col = 1;
      } else col++;
      i++;
    }
  };
  while (i < src.length && errors.length < MAX_ERRORS) {
    const c = src[i];
    if (c === "/" && src[i + 1] === "*") {
      const sl = line;
      const sc = col;
      const end = src.indexOf("*/", i + 2);
      if (end === -1) {
        errors.push({ line: sl, col: sc, message: "Unterminated comment." });
        break;
      }
      adv(end + 2 - i);
      continue;
    }
    if (c === '"' || c === "'") {
      const sl = line;
      const sc = col;
      adv();
      let closed = false;
      while (i < src.length) {
        const d = src[i];
        if (d === "\\") {
          adv(2);
          continue;
        }
        if (d === "\n") break;
        if (d === c) {
          adv();
          closed = true;
          break;
        }
        adv();
      }
      if (!closed) errors.push({ line: sl, col: sc, message: "Unterminated string." });
      continue;
    }
    if (c === "\\") {
      adv(2);
      continue;
    }
    if (c === "{" || c === "(" || c === "[") stack.push({ ch: c, line, col });
    else if (c === "}" || c === ")" || c === "]") {
      const top = stack.pop();
      if (!top || top.ch !== pairs[c]) errors.push({ line, col, message: `Unexpected "${c}".` });
    }
    adv();
  }
  if (errors.length === 0) {
    for (const s of stack.slice(-3)) errors.push({ line: s.line, col: s.col, message: `Unclosed "${s.ch}".` });
  }
  return errors;
}

export function checkJson(src: string): SyntaxIssue[] {
  try {
    JSON.parse(src);
    return [];
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Invalid JSON.";
    const m = /position (\d+)/.exec(msg);
    let line = 1;
    let col = 1;
    if (m) {
      const pos = Math.min(Number(m[1]), src.length);
      for (let k = 0; k < pos; k++) {
        if (src[k] === "\n") {
          line++;
          col = 1;
        } else col++;
      }
    }
    return [{ line, col, message: msg.replace(/\s+in JSON at position \d+.*$/, "").slice(0, 200) }];
  }
}

/** Syntax-only check of TS/TSX via transpileModule diagnostics (semantic type errors are not detected). */
export async function checkTypeScript(src: string, fileName: string): Promise<SyntaxIssue[]> {
  const ts = (await import("typescript")).default;
  const tsx = fileName.toLowerCase().endsWith(".tsx");
  const out = ts.transpileModule(src, {
    fileName: tsx ? "file.tsx" : "file.ts",
    reportDiagnostics: true,
    compilerOptions: {
      target: ts.ScriptTarget.ESNext,
      module: ts.ModuleKind.ESNext,
      jsx: ts.JsxEmit.Preserve,
      isolatedModules: true,
    },
  });
  const issues: SyntaxIssue[] = [];
  for (const d of out.diagnostics ?? []) {
    if (d.category !== ts.DiagnosticCategory.Error) continue;
    let line = 1;
    let col = 1;
    if (d.file && typeof d.start === "number") {
      const lc = d.file.getLineAndCharacterOfPosition(d.start);
      line = lc.line + 1;
      col = lc.character + 1;
    }
    issues.push({ line, col, message: ts.flattenDiagnosticMessageText(d.messageText, "\n").slice(0, 300) });
    if (issues.length >= MAX_ERRORS) break;
  }
  return issues;
}

/** Pre-save validation by extension. Only syntax errors block; everything else is a warning. */
export async function validateContent(rel: string, content: string): Promise<ValidationResult> {
  const ext = path.posix.extname(rel).toLowerCase();
  const warnings: string[] = [];
  let errors: SyntaxIssue[] = [];
  if (ext === ".ts" || ext === ".tsx") errors = await checkTypeScript(content, rel);
  else if (ext === ".json") errors = checkJson(content);
  else if (ext === ".css") errors = checkCss(content);
  if (errors.length === 0 && content.trim() === "") warnings.push("File is empty.");
  if (errors.length === 0 && (ext === ".ts" || ext === ".tsx"))
    warnings.push("Only syntax was checked. Type errors are not detected before saving.");
  return { ok: errors.length === 0, errors, warnings };
}
