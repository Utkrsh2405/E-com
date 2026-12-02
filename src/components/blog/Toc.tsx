import type { Heading } from "@/lib/blog/seo";

export function Toc({ headings }: { headings: Heading[] }) {
  if (headings.length < 3) return null;
  return (
    <nav aria-label="Table of contents" className="mb-8 rounded-xl border border-black/10 p-4 text-sm dark:border-white/15">
      <p className="mb-2 font-semibold">On this page</p>
      <ol className="space-y-1">
        {headings.map((h) => (
          <li key={h.id} style={{ paddingLeft: `${(h.level - 2) * 12}px` }}>
            <a href={`#${h.id}`} className="hover:underline">{h.text}</a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
