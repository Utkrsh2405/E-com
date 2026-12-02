"use client";

import Link from "next/link";
import { useActionState, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { Alert, Badge, Button, Card, CardBody, CardHeader, Field, Input, Textarea, cn } from "@/components/ui";
import { checkBlogSlug, saveBlogPost, type BlogFormState } from "@/lib/blog/actions";
import { LIMITS, slugify, type BlogStatusValue } from "@/lib/blog/schema";
import { autoExcerpt } from "@/lib/blog/seo";
import ImageField from "./_components/ImageField";
import MarkdownEditor from "./_components/MarkdownEditor";
import SeoPanel from "./_components/SeoPanel";
import TagInput from "./_components/TagInput";
import { AltTextSuggest, AutoSeoCard, OutlineButton, TitleSuggest } from "./_components/BlogAi";

export type BlogInitial = {
  id?: string;
  title: string;
  slug: string;
  body: string;
  excerpt: string;
  featuredImage: string;
  featuredImageAlt: string;
  authorName: string;
  category: string;
  tags: string[];
  status: BlogStatusValue;
  /** ISO instant of publishedAt (publish or schedule time), if any. */
  publishedAt: string | null;
  updatedAt: string | null;
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string[];
  canonicalUrl: string;
  ogImage: string;
  noindex: boolean;
};

type F = Omit<BlogInitial, "id" | "publishedAt" | "updatedAt"> & { publishLocal: string };

const EMPTY: F = {
  title: "", slug: "", body: "", excerpt: "", featuredImage: "", featuredImageAlt: "", authorName: "", category: "", tags: [],
  status: "DRAFT", publishLocal: "", seoTitle: "", seoDescription: "", seoKeywords: [], canonicalUrl: "", ogImage: "", noindex: false,
};

const pad = (n: number) => String(n).padStart(2, "0");
function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function localToIso(v: string): string {
  const d = new Date(v);
  return v && !Number.isNaN(d.getTime()) ? d.toISOString() : "";
}
const stamp = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

const noop = () => () => {};
const noopStore = { subscribe: noop, client: () => true, server: () => false };

const STATUS_OPTS: { id: BlogStatusValue; label: string; hint: string }[] = [
  { id: "DRAFT", label: "Draft", hint: "Only visible to you" },
  { id: "SCHEDULED", label: "Scheduled", hint: "Goes live automatically" },
  { id: "PUBLISHED", label: "Published", hint: "Live on the blog" },
];

export default function BlogForm({
  initial,
  siteUrl,
  categories,
  tagSuggestions,
  aiEnabled = false,
}: {
  aiEnabled?: boolean;
  initial?: BlogInitial;
  siteUrl: string;
  categories: string[];
  tagSuggestions: string[];
}) {
  const base: F = initial
    ? { ...EMPTY, ...initial, publishLocal: toLocalInput(initial.publishedAt) }
    : EMPTY;
  const draftKey = `blog-draft:${initial?.id ?? "new"}`;
  const [f, setF] = useState<F>(base);
  const [baseline, setBaseline] = useState<F>(base);
  const [slugTouched, setSlugTouched] = useState(!!initial?.id);
  const [savedId, setSavedId] = useState(initial?.id);
  const [savedStatus, setSavedStatus] = useState<BlogStatusValue>(initial?.status ?? "DRAFT");
  const [savedSlug, setSavedSlug] = useState(initial?.slug ?? "");
  const [savedAt, setSavedAt] = useState<string | null>(initial?.updatedAt ?? null);
  const [handled, setHandled] = useState(false);
  const [slugHint, setSlugHint] = useState<{ slug: string; available: boolean; suggestion: string } | null>(null);
  const snap = useRef<F>(f);
  const formEl = useRef<HTMLFormElement>(null);
  const uid = useId();
  const mounted = useSyncExternalStore(noopStore.subscribe, noopStore.client, noopStore.server);

  const [state, action, pending] = useActionState(async (prev: BlogFormState, fd: FormData): Promise<BlogFormState> => {
    const r = await saveBlogPost(prev, fd);
    if (r?.ok && r.id) {
      const st = (fd.get("status") as BlogStatusValue) ?? "DRAFT";
      setSavedId(r.id);
      setSavedSlug(r.slug ?? "");
      setSavedStatus(st);
      setSavedAt(new Date().toISOString());
      setBaseline({ ...snap.current, slug: r.slug ?? snap.current.slug, status: st });
      setF((cur) => ({ ...cur, slug: r.slug ?? cur.slug, status: st }));
      setSlugTouched(true);
      try {
        localStorage.removeItem(draftKey);
      } catch {}
      if (!initial?.id) window.history.replaceState(null, "", `/admin/blog/${r.id}`);
    }
    return r;
  }, undefined);

  const fe = state?.fieldErrors ?? {};
  const dirty = JSON.stringify(f) !== JSON.stringify(baseline);

  const set = (patch: Partial<F>) => {
    setHandled(true);
    setF((cur) => ({ ...cur, ...patch }));
  };

  // Local draft (localStorage) --------------------------------------------------------------
  const stored = useSyncExternalStore(
    (cb) => {
      window.addEventListener("storage", cb);
      return () => window.removeEventListener("storage", cb);
    },
    () => {
      try {
        return localStorage.getItem(draftKey);
      } catch {
        return null;
      }
    },
    () => null,
  );
  useEffect(() => {
    if (!dirty) return;
    const t = setTimeout(() => {
      try {
        localStorage.setItem(draftKey, JSON.stringify({ at: new Date().toISOString(), base: initial?.updatedAt ?? null, f }));
      } catch {}
    }, 1000);
    return () => clearTimeout(t);
  }, [f, dirty, draftKey, initial?.updatedAt]);

  let restorable: { at: string; f: F; stale: boolean } | null = null;
  if (stored && !handled && !dirty) {
    try {
      const p = JSON.parse(stored) as { at?: string; base?: string | null; f?: Record<string, unknown> };
      if (p.f && typeof p.at === "string") {
        const merged: Record<string, unknown> = { ...baseline };
        for (const k of Object.keys(baseline) as (keyof F)[]) {
          const v = p.f[k];
          if (typeof v === typeof baseline[k] && Array.isArray(v) === Array.isArray(baseline[k])) merged[k] = v;
        }
        if (JSON.stringify(merged) !== JSON.stringify(baseline)) restorable = { at: p.at, f: merged as F, stale: !!initial?.updatedAt && (p.base ?? null) !== initial.updatedAt };
      }
    } catch {}
  }
  const discardDraft = () => {
    try {
      localStorage.removeItem(draftKey);
    } catch {}
    setHandled(true);
  };

  // Unsaved changes warning + Ctrl+S ---------------------------------------------------------
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        const b = formEl.current?.querySelector<HTMLButtonElement>("[data-primary]");
        if (b && !b.disabled) formEl.current?.requestSubmit(b);
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  // Slug availability (debounced) -------------------------------------------------------------
  const slugNorm = slugify(f.slug);
  useEffect(() => {
    if (!slugNorm || slugNorm === savedSlug) return;
    let live = true;
    const t = setTimeout(() => {
      checkBlogSlug(slugNorm, savedId)
        .then((r) => live && setSlugHint(r))
        .catch(() => live && setSlugHint(null));
    }, 450);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [slugNorm, savedSlug, savedId]);
  const hint = slugHint && slugHint.slug === slugNorm && slugNorm !== savedSlug ? slugHint : null;

  const setTitle = (title: string) => set(slugTouched ? { title } : { title, slug: slugify(title) });

  const isLive = savedId && savedStatus !== "DRAFT";
  const primaryStatus: BlogStatusValue = f.status === "DRAFT" ? "DRAFT" : f.status;
  const primaryLabel =
    f.status === "DRAFT" ? "Save draft" : f.status === "SCHEDULED" ? "Schedule" : savedStatus === "PUBLISHED" && savedId ? "Update" : "Publish";
  const publishIso = f.status === "SCHEDULED" ? localToIso(f.publishLocal) : "";

  const errorList = Object.entries(fe);
  const slugError = fe.slug;

  return (
    <form
      ref={formEl}
      action={action}
      onSubmit={() => {
        snap.current = f;
      }}
      className="pb-16"
    >
      {savedId && <input type="hidden" name="id" value={savedId} />}
      <input type="hidden" name="publishAt" value={publishIso} />

      {/* Sticky action bar */}
      <div className="sticky top-0 z-20 -mx-1 mb-5 flex flex-wrap items-center gap-3 border-b border-border bg-canvas/90 px-1 py-2.5 backdrop-blur">
        <Link href="/admin/blog" className="text-[13px] text-muted hover:text-text hover:underline">← All posts</Link>
        <div className="flex items-center gap-2 text-[13px]" aria-live="polite">
          {pending ? (
            <span className="text-muted">Saving…</span>
          ) : dirty ? (
            <Badge tone="warning">Unsaved changes</Badge>
          ) : savedAt ? (
            <span className="text-muted">Saved {stamp(savedAt)}</span>
          ) : (
            <span className="text-muted">Not saved yet</span>
          )}
        </div>
        <div className="ml-auto flex items-center gap-2">
          {isLive && savedStatus === "PUBLISHED" && (
            <a href={`/blog/${savedSlug}`} target="_blank" rel="noopener" className="hidden text-[13px] text-accent underline sm:inline">View live</a>
          )}
          <Button data-primary type="submit" name="status" value={primaryStatus} loading={pending} size="md" title="Ctrl+S">
            {primaryLabel}
          </Button>
        </div>
      </div>

      {restorable && (
        <Alert tone="info" title="Unsaved draft found in this browser">
          <p>Autosaved {stamp(restorable.at)}. Restore it?</p>
          {restorable.stale && <p className="mt-1 font-medium">The post was saved again after this draft was made; restoring will overwrite those newer changes.</p>}
          <div className="mt-2 flex gap-2">
            <Button type="button" size="sm" onClick={() => { setF(restorable.f); setSlugTouched(true); setHandled(true); }}>Restore</Button>
            <Button type="button" size="sm" variant="ghost" onClick={discardDraft}>Discard</Button>
          </div>
        </Alert>
      )}
      {state?.error && (
        <div className="mb-4" role="alert">
          <Alert tone="danger" title={state.error}>
            {errorList.length > 0 && (
              <ul className="list-disc pl-5">
                {errorList.map(([k, v]) => (
                  <li key={k}>{v}</li>
                ))}
              </ul>
            )}
          </Alert>
        </div>
      )}
      {state?.ok && !pending && !dirty && (
        <div className="mb-4" role="status">
          <Alert tone="success">{savedStatus === "DRAFT" ? "Draft saved." : savedStatus === "SCHEDULED" ? "Post scheduled." : "Post published."}</Alert>
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        {/* Main column */}
        <div className="min-w-0 space-y-5">
          <div>
            <label htmlFor={`${uid}-title`} className="sr-only">Title</label>
            <input
              id={`${uid}-title`}
              name="title"
              value={f.title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Post title"
              required
              maxLength={LIMITS.title}
              aria-invalid={fe.title ? true : undefined}
              className="w-full border-0 border-b border-border bg-transparent px-0 pb-2 text-3xl font-semibold leading-tight text-text outline-none placeholder:text-muted/60 focus-visible:border-ring aria-[invalid=true]:border-danger"
            />
            {fe.title && <p role="alert" className="mt-1 text-[13px] text-danger">{fe.title}</p>}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <TitleSuggest enabled={aiEnabled} title={f.title} body={f.body} onApply={setTitle} />
              <OutlineButton
                enabled={aiEnabled}
                title={f.title}
                body={f.body}
                onInsert={(md) => set({ body: f.body.trim() ? `${f.body.replace(/\s+$/, "")}\n\n${md}\n` : `${md}\n` })}
              />
            </div>
          </div>

          <div>
            <div className="flex items-center gap-2 rounded-lg border border-border bg-surface-muted px-3 py-1.5 text-[13px]">
              <span className="shrink-0 text-muted">URL</span>
              <span className="hidden min-w-0 shrink truncate text-muted sm:inline">{siteUrl.replace(/^https?:\/\//, "")}/blog/</span>
              <input
                id={`${uid}-slug`}
                name="slug"
                aria-label="URL slug"
                value={f.slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  set({ slug: e.target.value.toLowerCase().replace(/\s+/g, "-") });
                }}
                placeholder="auto-generated-from-title"
                aria-invalid={fe.slug ? true : undefined}
                className="min-w-0 flex-1 bg-transparent font-mono text-text outline-none placeholder:text-muted/60 aria-[invalid=true]:text-danger"
              />
              <button
                type="button"
                onClick={() => {
                  setSlugTouched(false);
                  set({ slug: slugify(f.title) });
                }}
                className="shrink-0 rounded text-xs text-accent underline focus-visible:outline-2 focus-visible:outline-ring"
              >
                Generate
              </button>
            </div>
            <p className="mt-1 min-h-5 text-xs" aria-live="polite">
              {slugError ? (
                <span role="alert" className="text-danger">
                  {slugError}
                  {state?.slugSuggestion && (
                    <button type="button" className="ml-2 underline" onClick={() => set({ slug: state.slugSuggestion! })}>Use it</button>
                  )}
                </span>
              ) : hint ? (
                hint.available ? (
                  <span className="text-success">Available</span>
                ) : (
                  <span className="text-warning">
                    Already used.
                    <button type="button" className="ml-2 underline" onClick={() => set({ slug: hint.suggestion })}>Use &quot;{hint.suggestion}&quot;</button>
                  </span>
                )
              ) : savedStatus !== "DRAFT" && savedId && slugNorm !== savedSlug ? (
                <span className="text-warning">Changing the URL of a live post breaks existing links.</span>
              ) : (
                <span className="text-muted">Leave blank to generate from the title.</span>
              )}
            </p>
          </div>

          <MarkdownEditor id={`${uid}-body`} name="body" value={f.body} onChange={(v) => set({ body: v })} error={fe.body} aiEnabled={aiEnabled} onExcerpt={(excerpt) => set({ excerpt })} currentExcerpt={f.excerpt} />

          <Field label="Excerpt" htmlFor={`${uid}-excerpt`} error={fe.excerpt} hint="Short summary shown on blog listings and used as a fallback meta description.">
            <Textarea
              id={`${uid}-excerpt`}
              name="excerpt"
              rows={3}
              value={f.excerpt}
              onChange={(e) => set({ excerpt: e.target.value })}
              aria-invalid={fe.excerpt ? true : undefined}
            />
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <Button type="button" size="sm" variant="secondary" disabled={!f.body.trim()} onClick={() => set({ excerpt: autoExcerpt(f.body, 200) })}>
                Generate from content
              </Button>
              <span className={cn("text-xs", f.excerpt.length > LIMITS.excerpt ? "text-danger" : "text-muted")}>{f.excerpt.length}/{LIMITS.excerpt}</span>
            </div>
          </Field>
        </div>

        {/* Sidebar */}
        <aside className="min-w-0 space-y-5" aria-label="Post settings">
          <Card>
            <CardHeader title="Publish" />
            <CardBody className="space-y-4">
              <fieldset>
                <legend className="mb-1.5 text-[13px] font-medium text-text">Status</legend>
                <div className="grid grid-cols-3 gap-1 rounded-lg border border-border bg-surface-muted p-0.5">
                  {STATUS_OPTS.map((o) => (
                    <label
                      key={o.id}
                      title={o.hint}
                      className={cn(
                        "cursor-pointer rounded-md px-2 py-1.5 text-center text-[13px] font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring",
                        f.status === o.id ? "bg-surface text-text shadow-sm" : "text-muted hover:text-text",
                      )}
                    >
                      <input type="radio" name={`${uid}-status`} value={o.id} checked={f.status === o.id} onChange={() => set({ status: o.id })} className="sr-only" />
                      {o.label}
                    </label>
                  ))}
                </div>
                <p className="mt-1.5 text-xs text-muted">{STATUS_OPTS.find((o) => o.id === f.status)?.hint}</p>
              </fieldset>

              {f.status === "SCHEDULED" && (
                <Field label="Publish date and time" htmlFor={`${uid}-when`} error={fe.publishAt} hint="Your local time. The post goes live automatically.">
                  {mounted ? (
                    <Input id={`${uid}-when`} type="datetime-local" value={f.publishLocal} onChange={(e) => set({ publishLocal: e.target.value })} aria-invalid={fe.publishAt ? true : undefined} required />
                  ) : (
                    <div className="h-10 rounded-lg border border-border bg-surface-muted" />
                  )}
                </Field>
              )}

              <div className="flex flex-wrap gap-2">
                <Button type="submit" name="status" value={primaryStatus} loading={pending} className="flex-1">
                  {primaryLabel}
                </Button>
                {f.status !== "DRAFT" && (
                  <Button type="submit" name="status" value="DRAFT" variant="secondary" disabled={pending} onClick={() => setF((c) => ({ ...c, status: "DRAFT" }))}>
                    Save as draft
                  </Button>
                )}
              </div>
              <p className="text-xs text-muted">
                {savedAt ? `Last saved ${stamp(savedAt)}.` : "Not saved yet."} Autosaves a local copy while you type.
              </p>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Featured image" description="Shown on listings and when the post is shared." />
            <CardBody className="space-y-3">
              <ImageField
                value={f.featuredImage}
                onChange={(url) => set(url ? { featuredImage: url } : { featuredImage: "", featuredImageAlt: "" })}
                onPickAlt={(alt) => !f.featuredImageAlt && set({ featuredImageAlt: alt })}
                label="featured image"
              />
              <input type="hidden" name="featuredImage" value={f.featuredImage} />
              {fe.featuredImage && <p role="alert" className="text-[13px] text-danger">{fe.featuredImage}</p>}
              <AltTextSuggest enabled={aiEnabled} imageUrl={f.featuredImage} title={f.title} excerpt={f.excerpt} onApply={(alt) => set({ featuredImageAlt: alt })} />
              <Field label="Alt text" htmlFor={`${uid}-alt`} error={fe.featuredImageAlt} hint="Describe the image for screen readers and image search.">
                <Input id={`${uid}-alt`} name="featuredImageAlt" value={f.featuredImageAlt} onChange={(e) => set({ featuredImageAlt: e.target.value })} disabled={!f.featuredImage} maxLength={LIMITS.alt} aria-invalid={fe.featuredImageAlt ? true : undefined} />
              </Field>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Organization" />
            <CardBody className="space-y-4">
              <Field label="Author" htmlFor={`${uid}-author`} error={fe.authorName}>
                <Input id={`${uid}-author`} name="authorName" value={f.authorName} onChange={(e) => set({ authorName: e.target.value })} maxLength={LIMITS.author} aria-invalid={fe.authorName ? true : undefined} />
              </Field>
              <Field label="Category" htmlFor={`${uid}-cat`} error={fe.category} hint="Pick an existing one or type a new one.">
                <Input id={`${uid}-cat`} name="category" list={`${uid}-cats`} value={f.category} onChange={(e) => set({ category: e.target.value })} maxLength={LIMITS.category} aria-invalid={fe.category ? true : undefined} />
                <datalist id={`${uid}-cats`}>
                  {categories.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </Field>
              <Field label="Tags" htmlFor={`${uid}-tags`} error={fe.tags} hint={`Enter or comma to add. Up to ${LIMITS.maxTags}.`}>
                <TagInput id={`${uid}-tags`} value={f.tags} onChange={(v) => set({ tags: v })} suggestions={tagSuggestions} max={LIMITS.maxTags} itemMax={LIMITS.tag} placeholder="Add tag" aria-invalid={!!fe.tags} />
                <input type="hidden" name="tags" value={f.tags.join(",")} />
              </Field>
            </CardBody>
          </Card>

          <AutoSeoCard
            enabled={aiEnabled}
            title={f.title}
            body={f.body}
            current={{ seoTitle: f.seoTitle, seoDescription: f.seoDescription, seoKeywords: f.seoKeywords, excerpt: f.excerpt, tags: f.tags, category: f.category }}
            onApply={(p) => set(p)}
          />

          <SeoPanel
            aiEnabled={aiEnabled}
            f={{ ...f }}
            set={(p) => set(p)}
            siteUrl={siteUrl}
            errors={fe}
          />
        </aside>
      </div>
    </form>
  );
}
