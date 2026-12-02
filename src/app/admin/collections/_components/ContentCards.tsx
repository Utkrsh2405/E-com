"use client";

import { useMemo, useState, type ReactNode } from "react";
import { parseMarkdown, type Inline } from "@/lib/collections/markdown";
import { AiSeoSuggest } from "@/components/admin/products/AiSuggest";
import { Card,CardBody, CardHeader, Field, Input, Textarea } from "@/components/ui";

function renderInline(parts: Inline[]): ReactNode[] {
  return parts.map((p, i) => {
    if (p.t === "bold") return <strong key={i}>{p.v}</strong>;
    if (p.t === "em") return <em key={i}>{p.v}</em>;
    if (p.t === "link") return <a key={i} href={p.href} rel="noopener noreferrer nofollow" className="text-accent underline" onClick={(e) => e.preventDefault()}>{p.v}</a>;
    return <span key={i}>{p.v}</span>;
  });
}

export function DescriptionCard({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [preview, setPreview] = useState(false);
  const blocks = useMemo(() => parseMarkdown(value), [value]);
  return (
    <Card>
      <CardHeader
        title="Description"
        description="Markdown: # headings, **bold**, *italic*, - lists, [links](https://…)."
        actions={
          <button type="button" className="text-sm text-accent hover:underline" onClick={() => setPreview((v) => !v)} aria-pressed={preview}>
            {preview ? "Edit" : "Preview"}
          </button>
        }
      />
      <CardBody>
        {preview ? (
          <div className="min-h-32 space-y-2 text-sm">
            {blocks.length === 0 && <p className="text-muted">Nothing to preview.</p>}
            {blocks.map((b, i) =>
              b.t === "h" ? <p key={i} className={b.level === 1 ? "text-xl font-semibold" : b.level === 2 ? "text-lg font-semibold" : "font-semibold"}>{renderInline(b.inline)}</p>
              : b.t === "ul" ? <ul key={i} className="list-disc pl-5">{b.items.map((it, j) => <li key={j}>{renderInline(it)}</li>)}</ul>
              : <p key={i}>{renderInline(b.inline)}</p>,
            )}
          </div>
        ) : (
          <Textarea aria-label="Description (markdown)" rows={7} maxLength={5000} value={value} onChange={(e) => onChange(e.target.value)} />
        )}
        <p className="mt-1 text-right text-xs text-muted">{value.length}/5000</p>
      </CardBody>
    </Card>
  );
}

export function SeoCard({
  title, description, seoTitle, seoDescription, slug, onChange, aiEnabled = false,
}: { title: string; description: string; seoTitle: string; seoDescription: string; slug: string; onChange: (p: { title?: string; description?: string }) => void; aiEnabled?: boolean }) {
  const shownTitle = (seoTitle || title || "Collection title").slice(0, 70);
  const plain = description.replace(/[#*[\]()_`>-]/g, "").replace(/\s+/g, " ").trim();
  const shownDesc = (seoDescription || plain || "Add a meta description to control how this collection appears in search results.").slice(0, 160);
  return (
    <Card>
      <CardHeader
        title="Search engine listing"
        description="How this collection may appear in search results."
        actions={
          <AiSeoSuggest
            task="collection.seo"
            enabled={aiEnabled}
            title={title}
            description={description}
            existing={description}
            onApply={(r) => onChange({ title: r.seoTitle.slice(0, 70), description: r.metaDescription.slice(0, 320) })}
          />
        }
      />
      <CardBody className="space-y-4">
        <div className="rounded-lg border border-border bg-surface-muted/40 p-3">
          <div className="truncate text-xs text-muted">/collections/{slug || "handle"}</div>
          <div className="truncate text-base text-accent">{shownTitle}</div>
          <div className="line-clamp-2 text-sm text-muted">{shownDesc}</div>
        </div>
        <Field label="Page title" htmlFor="seo-title" hint={`${seoTitle.length}/70`}>
          <Input id="seo-title" maxLength={70} value={seoTitle} onChange={(e) => onChange({ title: e.target.value })} placeholder={title} />
        </Field>
        <Field label="Meta description" htmlFor="seo-desc" hint={`${seoDescription.length}/320 (about 160 shows in results)`}>
          <Textarea id="seo-desc" rows={3} maxLength={320} value={seoDescription} onChange={(e) => onChange({ description: e.target.value })} />
        </Field>
      </CardBody>
    </Card>
  );
}
