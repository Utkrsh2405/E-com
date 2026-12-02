import type { ReactNode } from "react";
import { isSafeUrl } from "./schema";
import { headingId, plainText } from "./seo";

/**
 * Tiny, safe markdown renderer. Supports: # / ## / ### headings, paragraphs,
 * - / * / 1. lists, **bold**, *italic*, [text](url). Everything else is plain text.
 * Output is React elements only (React escapes text); raw HTML is never emitted.
 * Link URLs are validated (relative, https, mailto only).
 */

const INLINE_RE = /\*\*([^*]+?)\*\*|\*([^*\s][^*]*?)\*|\[([^\]]+)\]\(([^)\s]+)\)/g;

function renderInline(text: string, keyPrefix: string, depth = 0): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let n = 0;
  for (const m of text.matchAll(INLINE_RE)) {
    const idx = m.index ?? 0;
    if (idx > last) out.push(text.slice(last, idx));
    const key = `${keyPrefix}-${n++}`;
    const nested = (s: string) => (depth < 3 ? renderInline(s, key, depth + 1) : [s]);
    if (m[1] !== undefined) out.push(<strong key={key}>{nested(m[1])}</strong>);
    else if (m[2] !== undefined) out.push(<em key={key}>{nested(m[2])}</em>);
    else if (isSafeUrl(m[4])) {
      const external = /^https:/i.test(m[4]);
      out.push(
        <a
          key={key}
          href={m[4]}
          className="underline"
          {...(external ? { rel: "noopener noreferrer nofollow", target: "_blank" } : {})}
        >
          {nested(m[3])}
        </a>,
      );
    } else out.push(m[0]);
    last = idx + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const HEADING = /^(#{1,3})\s+(.+)$/;
const UL = /^\s*[-*]\s+(.+)$/;
const OL = /^\s*\d+[.)]\s+(.+)$/;
const IMG = /^!\[([^\]]*)\]\(([^)\s]+)\)$/;

export function renderMarkdown(src: string): ReactNode[] {
  const lines = src.replace(/\r\n?/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let para: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  let k = 0;
  const usedIds = new Set<string>();

  const flushPara = () => {
    if (!para.length) return;
    const key = `p${k++}`;
    blocks.push(<p key={key}>{renderInline(para.join(" "), key)}</p>);
    para = [];
  };
  const flushList = () => {
    if (!list) return;
    const key = `l${k++}`;
    const items = list.items.map((it, i) => <li key={i}>{renderInline(it, `${key}-${i}`)}</li>);
    blocks.push(list.ordered ? <ol key={key}>{items}</ol> : <ul key={key}>{items}</ul>);
    list = null;
  };

  for (const line of lines) {
    if (!line.trim()) {
      flushPara();
      flushList();
      continue;
    }
    const img = IMG.exec(line.trim());
    if (img && isSafeUrl(img[2]) && !img[2].startsWith("#") && !img[2].startsWith("mailto:")) {
      flushPara();
      flushList();
      // eslint-disable-next-line @next/next/no-img-element
      blocks.push(<img key={`i${k++}`} src={img[2]} alt={img[1]} loading="lazy" className="h-auto max-w-full rounded-lg" />);
      continue;
    }
    const h = HEADING.exec(line);
    if (h) {
      flushPara();
      flushList();
      const key = `h${k++}`;
      const content = renderInline(h[2].trim(), key);
      const id = headingId(plainText(h[2]), usedIds);
      // Page title is the h1, so body headings start at h2.
      blocks.push(
        h[1].length === 1 ? (
          <h2 key={key} id={id}>{content}</h2>
        ) : h[1].length === 2 ? (
          <h3 key={key} id={id}>{content}</h3>
        ) : (
          <h4 key={key} id={id}>{content}</h4>
        ),
      );
      continue;
    }
    const ul = UL.exec(line);
    const ol = ul ? null : OL.exec(line);
    if (ul || ol) {
      flushPara();
      const ordered = !!ol;
      if (list && list.ordered !== ordered) flushList();
      list ??= { ordered, items: [] };
      list.items.push((ul ?? ol)![1]);
      continue;
    }
    flushList();
    para.push(line.trim());
  }
  flushPara();
  flushList();
  return blocks;
}

export function MarkdownBody({ source }: { source: string }) {
  return (
    <div className="space-y-4 leading-relaxed [&_h2]:mt-6 [&_h2]:text-2xl [&_h2]:font-semibold [&_h3]:mt-4 [&_h3]:text-xl [&_h3]:font-semibold [&_h4]:font-semibold [&_ol]:list-decimal [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:pl-6">
      {renderMarkdown(source)}
    </div>
  );
}

/** Plain-text excerpt for meta descriptions and list previews. */
export function excerpt(src: string, max = 160): string {
  const t = src
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[#*>_`-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}
