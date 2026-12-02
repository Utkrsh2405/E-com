"use client";

import { useState } from "react";
import { AiSparkle, AiSuggestPopover, useAi } from "@/components/ai";
import { Button, Card, CardBody, CardHeader, cn } from "@/components/ui";
import type { AiOutput } from "@/lib/ai/tasks";

type Tone = "professional" | "friendly" | "luxury" | "playful";
export const TONE_OPTIONS: { id: Tone; label: string }[] = [
  { id: "professional", label: "Professional" },
  { id: "friendly", label: "Friendly" },
  { id: "luxury", label: "Luxury" },
  { id: "playful", label: "Playful" },
];

export function ToneSelect({ value, onChange, className }: { value: Tone; onChange: (t: Tone) => void; className?: string }) {
  return (
    <select
      aria-label="Tone of voice"
      value={value}
      onChange={(e) => onChange(e.target.value as Tone)}
      className={cn("h-8 rounded-lg border border-border bg-surface px-2 text-xs text-text", className)}
    >
      {TONE_OPTIONS.map((t) => (
        <option key={t.id} value={t.id}>
          {t.label}
        </option>
      ))}
    </select>
  );
}

/** Suggest titles from the draft body (or the current title as topic) and apply one. */
export function TitleSuggest({ enabled, title, body, onApply }: { enabled: boolean; title: string; body: string; onApply: (t: string) => void }) {
  const ai = useAi("blog.titles");
  const [open, setOpen] = useState(false);
  const [tone, setTone] = useState<Tone>("professional");
  const can = !!(title.trim() || body.trim());
  const go = (t = tone) => void ai.run({ topic: title.slice(0, 500), content: body.slice(0, 6000), tone: t });
  return (
    <div className="relative flex items-center gap-2">
      <AiSparkle
        enabled={enabled}
        label="Suggest titles"
        loading={ai.pending}
        disabled={!can}
        title={can ? undefined : "Write a few lines or a working title first"}
        onClick={() => {
          setOpen(true);
          go();
        }}
      />
      {enabled && <ToneSelect value={tone} onChange={setTone} />}
      <AiSuggestPopover
        open={open}
        onClose={() => setOpen(false)}
        title="Title ideas"
        className="absolute left-0 top-full mt-2"
        suggestions={ai.data?.titles ?? []}
        loading={ai.pending}
        error={ai.error}
        onApply={(s) => {
          onApply(s);
          setOpen(false);
        }}
        onRegenerate={() => go()}
      />
    </div>
  );
}

/** Generate an outline from the title; the user inserts it into the body. */
export function OutlineButton({ enabled, title, body, onInsert }: { enabled: boolean; title: string; body: string; onInsert: (md: string) => void }) {
  const ai = useAi("blog.outline");
  const [open, setOpen] = useState(false);
  const outline = ai.data?.outline ?? [];
  const md = outline.map((s) => `## ${s.heading}\n\n${s.points.map((p) => `- ${p}`).join("\n")}`).join("\n\n");
  const go = () => void ai.run({ topic: title.slice(0, 500), content: body.slice(0, 4000), tone: "professional" });
  return (
    <div className="relative">
      <AiSparkle
        enabled={enabled}
        label="Generate outline"
        loading={ai.pending}
        disabled={!title.trim()}
        title={title.trim() ? undefined : "Add a title first"}
        onClick={() => {
          setOpen(true);
          go();
        }}
      />
      {open && (
        <div className="absolute left-0 top-full z-30 mt-2 w-[min(28rem,90vw)]">
          <AiSuggestPopover
            open
            onClose={() => setOpen(false)}
            title="Outline"
            className="max-w-none"
            suggestions={md ? [md] : []}
            loading={ai.pending}
            error={ai.error}
            onApply={(s) => {
              onInsert(s);
              setOpen(false);
            }}
            onRegenerate={go}
          />
        </div>
      )}
    </div>
  );
}

type SeoResult = AiOutput<"blog.seo">;

/** Auto-fill SEO fields with a per-field Apply. */
export function AutoSeoCard({
  enabled,
  title,
  body,
  current,
  onApply,
}: {
  enabled: boolean;
  title: string;
  body: string;
  current: { seoTitle: string; seoDescription: string; seoKeywords: string[]; excerpt: string; tags: string[]; category: string };
  onApply: (patch: { seoTitle?: string; seoDescription?: string; seoKeywords?: string[]; excerpt?: string; tags?: string[]; category?: string }) => void;
}) {
  const ai = useAi("blog.seo");
  const [tone, setTone] = useState<Tone>("professional");
  const [done, setDone] = useState<Record<string, boolean>>({});
  const d: SeoResult | null = ai.data;
  const run = () => {
    setDone({});
    void ai.run({ title: title.slice(0, 300), content: body.slice(0, 12_000), tone });
  };
  const rows: { key: string; label: string; value: string; apply: () => void; same: boolean }[] = d
    ? [
        { key: "seoTitle", label: "SEO title", value: d.seoTitle, same: d.seoTitle === current.seoTitle, apply: () => onApply({ seoTitle: d.seoTitle.slice(0, 70) }) },
        { key: "meta", label: "Meta description", value: d.metaDescription, same: d.metaDescription === current.seoDescription, apply: () => onApply({ seoDescription: d.metaDescription.slice(0, 160) }) },
        { key: "kw", label: "Keywords", value: d.keywords.join(", "), same: d.keywords.join(",") === current.seoKeywords.join(","), apply: () => onApply({ seoKeywords: d.keywords.map((k) => k.toLowerCase()) }) },
        { key: "excerpt", label: "Excerpt", value: d.excerpt, same: d.excerpt === current.excerpt, apply: () => onApply({ excerpt: d.excerpt }) },
        { key: "tags", label: "Tags", value: d.tags.join(", "), same: d.tags.join(",") === current.tags.join(","), apply: () => onApply({ tags: d.tags }) },
        { key: "cat", label: "Category", value: d.category, same: d.category === current.category, apply: () => onApply({ category: d.category }) },
      ]
    : [];
  const mark = (k: string, fn: () => void) => {
    fn();
    setDone((s) => ({ ...s, [k]: true }));
  };
  return (
    <Card>
      <CardHeader title="AI SEO assistant" description="Draft SEO title, description, keywords, excerpt, tags and category from the post." />
      <CardBody className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <AiSparkle enabled={enabled} label="Auto-fill SEO" loading={ai.pending} disabled={!body.trim()} title={body.trim() ? undefined : "Write the post body first"} onClick={run} />
          {enabled && <ToneSelect value={tone} onChange={setTone} />}
        </div>
        {!enabled && (
          <p className="text-xs text-muted">Set up AI in Settings &gt; AI to draft SEO fields automatically.</p>
        )}
        <div aria-live="polite">
          {ai.error && <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{ai.error}</p>}
        </div>
        {rows.length > 0 && (
          <>
            <ul className="space-y-2">
              {rows.map((r) => (
                <li key={r.key} className="rounded-lg border border-border bg-surface-muted p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-muted">{r.label}</span>
                    <Button size="sm" variant="secondary" disabled={done[r.key] || r.same || !r.value} onClick={() => mark(r.key, r.apply)}>
                      {done[r.key] || r.same ? "Applied" : "Apply"}
                    </Button>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm text-text">{r.value || "-"}</p>
                </li>
              ))}
            </ul>
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-muted">AI can be wrong. Review before saving.</p>
              <Button size="sm" variant="ghost" onClick={() => rows.forEach((r) => !r.same && r.value && !done[r.key] && mark(r.key, r.apply))}>
                Apply all
              </Button>
            </div>
          </>
        )}
      </CardBody>
    </Card>
  );
}

/** Suggest alt text from the image file name, title and nearby text. */
export function AltTextSuggest({ enabled, imageUrl, title, excerpt, onApply }: { enabled: boolean; imageUrl: string; title: string; excerpt: string; onApply: (alt: string) => void }) {
  const ai = useAi("blog.altText");
  const [open, setOpen] = useState(false);
  const go = () => {
    let name = "";
    try {
      name = decodeURIComponent(new URL(imageUrl, "http://x").pathname.split("/").pop() ?? "").replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ");
    } catch {}
    void ai.run({ context: `File name: ${name}\nPost title: ${title}\nSummary: ${excerpt}`.slice(0, 1000) });
  };
  return (
    <div className="relative">
      <AiSparkle
        enabled={enabled}
        label="Suggest alt text"
        loading={ai.pending}
        disabled={!imageUrl}
        title={imageUrl ? undefined : "Choose a featured image first"}
        onClick={() => {
          setOpen(true);
          go();
        }}
      />
      <AiSuggestPopover
        open={open}
        onClose={() => setOpen(false)}
        title="Alt text"
        className="absolute left-0 top-full mt-2"
        suggestions={ai.data ? [ai.data.altText] : []}
        loading={ai.pending}
        error={ai.error}
        onApply={(s) => {
          onApply(s.slice(0, 160));
          setOpen(false);
        }}
        onRegenerate={go}
      />
    </div>
  );
}

export type SeoEdit = AiOutput<"blog.seoFix">["edits"][number];

/** Per-check "Fix with AI": proposes edits for one failing check, each applied by the user. */
export function SeoFixButton({
  enabled,
  check,
  post,
  onApplyEdit,
}: {
  enabled: boolean;
  check: { label: string; tip: string };
  post: { title: string; metaDescription: string; excerpt: string; content: string };
  onApplyEdit: (e: SeoEdit) => void;
}) {
  const ai = useAi("blog.seoFix");
  const [applied, setApplied] = useState<Record<number, boolean>>({});
  const edits = ai.data?.edits ?? [];
  const go = () => {
    setApplied({});
    void ai.run({
      title: post.title.slice(0, 300),
      metaDescription: post.metaDescription.slice(0, 400),
      excerpt: post.excerpt.slice(0, 600),
      content: post.content.slice(0, 8000),
      checks: [{ label: check.label.slice(0, 160), pass: false, hint: check.tip.slice(0, 300) }],
    });
  };
  return (
    <div className="mt-1.5">
      <AiSparkle enabled={enabled} label="Fix with AI" loading={ai.pending} onClick={go} />
      <div aria-live="polite">
        {ai.error && <p role="alert" className="mt-1.5 text-xs text-danger">{ai.error}</p>}
      </div>
      {ai.data && edits.length === 0 && !ai.pending && <p className="mt-1.5 text-xs text-muted">No suggested change for this check.</p>}
      {edits.length > 0 && (
        <ul className="mt-2 space-y-1.5">
          {edits.map((e, i) => (
            <li key={i} className="rounded-lg border border-border bg-surface-muted p-2">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted">{e.field === "content" ? "Add to body" : e.field}</p>
              <p className="mt-0.5 whitespace-pre-wrap break-words text-[13px] text-text">{e.value}</p>
              <p className="mt-0.5 text-xs text-muted">{e.reason}</p>
              <Button
                size="sm"
                variant="secondary"
                className="mt-1.5"
                disabled={applied[i]}
                onClick={() => {
                  onApplyEdit(e);
                  setApplied((s) => ({ ...s, [i]: true }));
                }}
              >
                {applied[i] ? "Applied" : "Apply"}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Maps an AI SEO edit onto form fields. Body edits are appended, never replacing text. */
export function editToPatch(e: SeoEdit, body: string, keywords: string[]) {
  switch (e.field) {
    case "seoTitle":
      return { seoTitle: e.value.slice(0, 70) };
    case "metaDescription":
      return { seoDescription: e.value.slice(0, 160) };
    case "excerpt":
      return { excerpt: e.value };
    case "keywords":
      return { seoKeywords: Array.from(new Set([...keywords, ...e.value.split(",").map((k) => k.trim().toLowerCase()).filter(Boolean)])).slice(0, 12) };
    case "content":
      return { body: `${body.replace(/\s+$/, "")}\n\n${e.value}\n` };
  }
}
