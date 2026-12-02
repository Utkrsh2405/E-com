/* eslint-disable @next/next/no-img-element -- media hosts are admin-configured */
"use client";

import { useState } from "react";
import { Button, Card, CardBody, CardHeader, Field, Input, Switch, Textarea, cn } from "@/components/ui";
import { LIMITS } from "@/lib/blog/schema";
import { autoExcerpt, effectiveDescription, effectiveTitle, seoScore, serpPreview } from "@/lib/blog/seo";
import ImageField from "./ImageField";
import TagInput from "./TagInput";
import { SeoFixButton, editToPatch } from "./BlogAi";

export type SeoFields = {
  title: string;
  slug: string;
  body: string;
  excerpt: string;
  featuredImage: string;
  featuredImageAlt: string;
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string[];
  canonicalUrl: string;
  ogImage: string;
  noindex: boolean;
};

function Meter({ len, min, max, label }: { len: number; min: number; max: number; label: string }) {
  const tone = len === 0 ? "bg-border-strong" : len < min ? "bg-warning" : len <= max ? "bg-success" : "bg-danger";
  const pct = Math.min(100, Math.round((len / max) * 100));
  return (
    <div className="mt-1.5" aria-live="polite">
      <div className="h-1.5 overflow-hidden rounded-full bg-surface-muted" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(len, max)}>
        <div className={cn("h-full rounded-full transition-all", tone)} style={{ width: `${pct}%` }} />
      </div>
      <p className={cn("mt-1 text-xs", len > max ? "text-danger" : "text-muted")}>
        {len}/{max} characters{len > 0 && len < min ? ` · aim for ${min}+` : ""}{len > max ? " · may be cut off" : ""}
      </p>
    </div>
  );
}

const CHECK = {
  good: { dot: "bg-success", text: "text-success", label: "Good" },
  warn: { dot: "bg-warning", text: "text-warning", label: "Improve" },
  bad: { dot: "bg-danger", text: "text-danger", label: "Fix" },
} as const;

export default function SeoPanel({
  f,
  set,
  siteUrl,
  errors,
  aiEnabled = false,
}: {
  aiEnabled?: boolean;
  f: SeoFields;
  set: (patch: Partial<SeoFields>) => void;
  siteUrl: string;
  errors: Record<string, string | undefined>;
}) {
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const input = {
    title: f.title,
    slug: f.slug,
    body: f.body,
    excerpt: f.excerpt,
    featuredImage: f.featuredImage,
    featuredImageAlt: f.featuredImageAlt,
    seoTitle: f.seoTitle,
    seoDescription: f.seoDescription,
    seoKeywords: f.seoKeywords,
  };
  const { score, checks } = seoScore(input);
  const serp = serpPreview({ ...input, slug: f.slug || "post-url" }, siteUrl);
  const host = siteUrl.replace(/^https?:\/\//, "").replace(/\/+$/, "");
  const og = f.ogImage || f.featuredImage;
  const ogTitle = effectiveTitle(input) || "Post title";
  const ogDesc = effectiveDescription(input);
  const scoreTone = score >= 80 ? "text-success" : score >= 50 ? "text-warning" : "text-danger";
  const [showChecks, setShowChecks] = useState(true);

  return (
    <Card>
      <CardHeader
        title="SEO and sharing"
        description="Control how this post looks in search results and social shares."
        actions={
          <div className="text-right" aria-live="polite">
            <div className={cn("text-xl font-semibold leading-none", scoreTone)}>{score}</div>
            <div className="text-[11px] text-muted">SEO score</div>
          </div>
        }
      />
      <CardBody className="space-y-5">
        <section aria-label="Search preview" className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-[13px] font-medium text-text">Google preview</h3>
            <div role="group" aria-label="Preview device" className="inline-flex rounded-lg border border-border bg-surface-muted p-0.5">
              {(["desktop", "mobile"] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={device === d}
                  onClick={() => setDevice(d)}
                  className={cn("rounded-md px-2.5 py-1 text-xs font-medium capitalize focus-visible:outline-2 focus-visible:outline-ring", device === d ? "bg-surface text-text shadow-sm" : "text-muted")}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>
          <div className={cn("rounded-lg border border-border bg-white p-3 text-left text-[#202124]", device === "mobile" ? "max-w-[22rem]" : "max-w-full")}>
            <div className="flex items-center gap-2 text-xs text-[#4d5156]">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#f1f3f4] text-[10px] font-bold uppercase">{host.charAt(0)}</span>
              <span className="min-w-0 truncate">{serp.breadcrumb}</span>
            </div>
            <div className={cn("mt-1 font-normal text-[#1a0dab]", device === "mobile" ? "text-[17px] leading-snug" : "text-xl leading-snug")}>{serp.title || "Post title"}</div>
            <div className={cn("mt-0.5 text-[#4d5156]", device === "mobile" ? "text-[13px] leading-snug" : "text-sm leading-snug")}>{serp.description || "Meta description appears here."}</div>
          </div>
        </section>

        <Field label="SEO title" htmlFor="seo-title" error={errors.seoTitle} hint="Defaults to the post title.">
          <div className="flex gap-2">
            <Input id="seo-title" name="seoTitle" value={f.seoTitle} onChange={(e) => set({ seoTitle: e.target.value })} placeholder={f.title || "Post title"} aria-invalid={errors.seoTitle ? true : undefined} />
            <Button type="button" size="sm" variant="secondary" className="h-10 shrink-0" onClick={() => set({ seoTitle: f.title.slice(0, 60) })} disabled={!f.title}>
              Use title
            </Button>
          </div>
          <Meter len={effectiveTitle(input).length} min={30} max={60} label="SEO title length" />
        </Field>

        <Field label="Meta description" htmlFor="seo-desc" error={errors.seoDescription} hint="Shown under the title in search results.">
          <Textarea id="seo-desc" name="seoDescription" rows={3} value={f.seoDescription} onChange={(e) => set({ seoDescription: e.target.value })} aria-invalid={errors.seoDescription ? true : undefined} />
          <div className="mt-1.5 flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="secondary" disabled={!f.excerpt.trim()} onClick={() => set({ seoDescription: f.excerpt.trim().slice(0, LIMITS.seoDescription) })}>
              Use excerpt
            </Button>
            <Button type="button" size="sm" variant="secondary" disabled={!f.body.trim()} onClick={() => set({ seoDescription: autoExcerpt(f.body, 155) })}>
              Auto-fill from content
            </Button>
          </div>
          <Meter len={f.seoDescription.trim().length} min={70} max={160} label="Meta description length" />
        </Field>

        <Field label="Meta keywords" htmlFor="seo-keywords" error={errors.seoKeywords} hint="Press Enter or comma to add. The first keyword is the focus keyword.">
          <TagInput id="seo-keywords" value={f.seoKeywords} onChange={(v) => set({ seoKeywords: v })} max={LIMITS.maxKeywords} lower itemMax={LIMITS.keyword} placeholder="Add keyword" aria-invalid={!!errors.seoKeywords} />
          <input type="hidden" name="seoKeywords" value={f.seoKeywords.join(",")} />
        </Field>

        <Field label="Canonical URL" htmlFor="seo-canonical" error={errors.canonicalUrl} hint="Only set when this content lives elsewhere first. Leave blank for the default.">
          <Input id="seo-canonical" name="canonicalUrl" inputMode="url" value={f.canonicalUrl} onChange={(e) => set({ canonicalUrl: e.target.value })} placeholder={`${siteUrl}/blog/${f.slug || "post-url"}`} aria-invalid={errors.canonicalUrl ? true : undefined} />
        </Field>

        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-text">Social image</span>
            {f.ogImage && f.featuredImage && (
              <button type="button" onClick={() => set({ ogImage: "" })} className="text-xs text-accent underline">Use featured image</button>
            )}
          </div>
          <ImageField value={f.ogImage} onChange={(url) => set({ ogImage: url })} label="social image" emptyHint={f.featuredImage ? "Using the featured image" : "Defaults to the featured image"} aspect="aspect-[1.91/1]" />
          <input type="hidden" name="ogImage" value={f.ogImage} />
          {errors.ogImage && <p role="alert" className="mt-1 text-[13px] text-danger">{errors.ogImage}</p>}
        </div>

        <section aria-label="Social share preview" className="space-y-2">
          <h3 className="text-[13px] font-medium text-text">Social share card</h3>
          <div className="max-w-sm overflow-hidden rounded-xl border border-border bg-surface">
            <div className="aspect-[1.91/1] bg-surface-muted">
              {og ? <img src={og} alt="" className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-xs text-muted">No image</div>}
            </div>
            <div className="space-y-0.5 border-t border-border p-3">
              <div className="text-[11px] uppercase tracking-wide text-muted">{host}</div>
              <div className="line-clamp-2 text-sm font-semibold text-text">{ogTitle}</div>
              <div className="line-clamp-2 text-xs text-muted">{ogDesc}</div>
            </div>
          </div>
        </section>

        <div className="rounded-lg border border-border bg-surface-muted p-3">
          <Switch name="noindex" checked={f.noindex} onChange={(e) => set({ noindex: e.target.checked })} label="Hide from search engines (noindex)" />
          <p className="mt-1.5 pl-12 text-xs text-muted">Also removes the post from the sitemap. Visitors with the link can still open it.</p>
        </div>

        <section aria-label="SEO checklist">
          <button
            type="button"
            aria-expanded={showChecks}
            onClick={() => setShowChecks((s) => !s)}
            className="flex w-full items-center justify-between rounded-md text-left text-[13px] font-medium text-text focus-visible:outline-2 focus-visible:outline-ring"
          >
            <span>Checklist ({checks.filter((c) => c.status === "good").length}/{checks.length} passing)</span>
            <span aria-hidden="true" className="text-muted">{showChecks ? "−" : "+"}</span>
          </button>
          {showChecks && (
            <ul className="mt-2 divide-y divide-border rounded-lg border border-border">
              {checks.map((c) => (
                <li key={c.id} className="flex items-start gap-2.5 px-3 py-2">
                  <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", CHECK[c.status].dot)} aria-hidden="true" />
                  <div className="min-w-0 text-[13px]">
                    <span className="font-medium text-text">{c.label}</span>
                    <span className={cn("ml-2 text-xs", CHECK[c.status].text)}>{CHECK[c.status].label}</span>
                    <p className="text-xs text-muted">{c.tip}</p>
                    {c.status !== "good" && (
                      <SeoFixButton
                        enabled={aiEnabled}
                        check={c}
                        post={{ title: f.title, metaDescription: f.seoDescription, excerpt: f.excerpt, content: f.body }}
                        onApplyEdit={(e) => set(editToPatch(e, f.body, f.seoKeywords))}
                      />
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </CardBody>
    </Card>
  );
}
