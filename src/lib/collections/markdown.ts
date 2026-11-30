/**
 * Tiny, safe markdown subset for collection descriptions: paragraphs, # headings, - lists, **bold**, *italic*, [text](url).
 * Produces a data structure (never HTML strings) so renderers use React elements and everything stays escaped.
 * Storefront templates may use renderBlocks() output or any markdown renderer; stored text is plain markdown.
 */
import { isSafeImageUrl } from "./rules";

export type Inline = { t: "text"; v: string } | { t: "bold"; v: string } | { t: "em"; v: string } | { t: "link"; v: string; href: string };
export type Block = { t: "h"; level: 1 | 2 | 3; inline: Inline[] } | { t: "p"; inline: Inline[] } | { t: "ul"; items: Inline[][] };

const INLINE_RE = /\*\*([^*]+)\*\*|\*([^*]+)\*|\[([^\]]{1,200})\]\(([^)\s]{1,2048})\)/g;

export function parseInline(s: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const m of s.matchAll(INLINE_RE)) {
    const i = m.index ?? 0;
    if (i > last) out.push({ t: "text", v: s.slice(last, i) });
    if (m[1] !== undefined) out.push({ t: "bold", v: m[1] });
    else if (m[2] !== undefined) out.push({ t: "em", v: m[2] });
    else if (isSafeImageUrl(m[4]) || m[4].startsWith("mailto:")) out.push({ t: "link", v: m[3], href: m[4] });
    else out.push({ t: "text", v: m[3] });
    last = i + m[0].length;
  }
  if (last < s.length) out.push({ t: "text", v: s.slice(last) });
  return out;
}

export function parseMarkdown(src: string): Block[] {
  const blocks: Block[] = [];
  let list: Inline[][] | null = null;
  let para: string[] = [];
  const flushPara = () => {
    if (para.length) blocks.push({ t: "p", inline: parseInline(para.join(" ")) });
    para = [];
  };
  const flushList = () => {
    if (list) blocks.push({ t: "ul", items: list });
    list = null;
  };
  for (const raw of src.slice(0, 20_000).split(/\r?\n/)) {
    const line = raw.trim();
    const h = /^(#{1,3})\s+(.+)$/.exec(line);
    const li = /^[-*]\s+(.+)$/.exec(line);
    if (!line) {
      flushPara();
      flushList();
    } else if (h) {
      flushPara();
      flushList();
      blocks.push({ t: "h", level: h[1].length as 1 | 2 | 3, inline: parseInline(h[2]) });
    } else if (li) {
      flushPara();
      (list ??= []).push(parseInline(li[1]));
    } else {
      flushList();
      para.push(line);
    }
  }
  flushPara();
  flushList();
  return blocks;
}
