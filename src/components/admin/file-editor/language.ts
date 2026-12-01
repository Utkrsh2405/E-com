export type Lang = "ts" | "css" | "json" | "html" | "md" | "plain";

export const extOf = (path: string) => path.slice(path.lastIndexOf(".") + 1).toLowerCase();
export const baseName = (path: string) => path.slice(path.lastIndexOf("/") + 1);
export const dirName = (path: string) => (path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "");

export function langOf(path: string): Lang {
  switch (extOf(path)) {
    case "ts":
    case "tsx":
    case "js":
    case "mjs":
      return "ts";
    case "css":
      return "css";
    case "json":
      return "json";
    case "html":
    case "svg":
      return "html";
    case "md":
      return "md";
    default:
      return "plain";
  }
}

export const LANG_LABEL: Record<string, string> = {
  tsx: "TypeScript React",
  ts: "TypeScript",
  js: "JavaScript",
  mjs: "JavaScript",
  css: "CSS",
  json: "JSON",
  html: "HTML",
  svg: "SVG",
  md: "Markdown",
  txt: "Plain text",
};

/** Map a source file to a storefront URL worth opening after an edit. Dynamic routes fall back to their parent. */
export function storefrontUrl(path: string): string {
  const theme = /^public\/theme\/(.+)$/.exec(path);
  if (theme) return `/theme/${theme[1]}`;
  const m = /^src\/app\/\((?:shop|home)\)\/(.*)$/.exec(path);
  if (!m) return "/";
  const segs = m[1].split("/").slice(0, -1); // drop file name
  const out: string[] = [];
  for (const s of segs) {
    if (s.startsWith("[") || s.startsWith("@")) break;
    if (s.startsWith("(") && s.endsWith(")")) continue;
    out.push(s);
  }
  return "/" + out.join("/");
}
