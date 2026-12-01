import type { ReactNode } from "react";
import { safeHref } from "./safe-core";

/**
 * Tiny safe markdown subset rendered as React elements (never raw HTML):
 *   # / ## / ### headings, "- " or "* " lists, blank-line paragraphs,
 *   **bold**, *italic*, [text](url) with url restricted to safe URLs.
 */
const INLINE = /\*\*([^*]+)\*\*|\*([^*]+)\*|\[([^\]]+)\]\(([^)\s]+)\)/g;

function inline(text: string, keyBase: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let i = 0;
  for (const m of text.matchAll(INLINE)) {
    const idx = m.index ?? 0;
    if (idx > last) out.push(text.slice(last, idx));
    const key = `${keyBase}-${i++}`;
    if (m[1] !== undefined) out.push(<strong key={key}>{m[1]}</strong>);
    else if (m[2] !== undefined) out.push(<em key={key}>{m[2]}</em>);
    else {
      const href = safeHref(m[4]);
      out.push(
        href ? (
          <a key={key} href={href} className="underline" rel="noopener noreferrer nofollow">
            {m[3]}
          </a>
        ) : (
          m[3]
        ),
      );
    }
    last = idx + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function Markdown({ source, className = "" }: { source: string; className?: string }) {
  const blocks = source.replace(/\r\n?/g, "\n").split(/\n{2,}/);
  const nodes: ReactNode[] = [];
  blocks.forEach((raw, bi) => {
    const block = raw.trim();
    if (!block) return;
    const lines = block.split("\n");
    const key = `b${bi}`;
    const heading = /^(#{1,3})\s+(.*)$/.exec(lines[0]);
    if (heading && lines.length === 1) {
      const level = heading[1].length;
      const cls = level === 1 ? "text-3xl font-semibold" : level === 2 ? "text-2xl font-semibold" : "text-xl font-semibold";
      const Tag = (level === 1 ? "h2" : level === 2 ? "h3" : "h4") as "h2" | "h3" | "h4";
      nodes.push(
        <Tag key={key} className={cls}>
          {inline(heading[2], key)}
        </Tag>,
      );
      return;
    }
    if (lines.every((l) => /^[-*]\s+/.test(l))) {
      nodes.push(
        <ul key={key} className="list-disc space-y-1 pl-6">
          {lines.map((l, li) => (
            <li key={li}>{inline(l.replace(/^[-*]\s+/, ""), `${key}-${li}`)}</li>
          ))}
        </ul>,
      );
      return;
    }
    nodes.push(
      <p key={key}>
        {lines.map((l, li) => (
          <span key={li}>
            {li > 0 && <br />}
            {inline(l, `${key}-${li}`)}
          </span>
        ))}
      </p>,
    );
  });
  return <div className={`space-y-4 ${className}`}>{nodes}</div>;
}
