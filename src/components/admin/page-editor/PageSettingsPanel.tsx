/* eslint-disable @next/next/no-img-element -- media hosts are admin-configured */
"use client";

import { useEffect, useId, useState, useTransition } from "react";
import { isSafeUrl } from "@/components/blocks/safe-core";
import { getPageSettingsForEditor, savePageSettings } from "@/lib/pages/settings-actions";
import { DEFAULT_PAGE_SETTINGS, DESCRIPTION_RECOMMENDED, TITLE_RECOMMENDED, validatePageSettings, type PageSettings } from "@/lib/pages/settings-shared";
import { Alert, Button, Input, Switch, Textarea, cn } from "@/components/ui";
import { AiSeoSuggest } from "@/components/admin/products/AiSuggest";
import { Drawer } from "./controls/Drawer";
import { FieldShell } from "./fields/FieldShell";
import { MediaPicker } from "./lazy-media";

export type PageSettingsPanelProps = {
  pageId: string;
  onClose: () => void;
  onSaved?: (s: PageSettings) => void;
  onToast?: (t: { kind: "ok" | "err" | "info"; text: string }) => void;
  /** Defaults to true: when AI is not set up the suggestion shows a clear message instead. */
  aiEnabled?: boolean;
};

function Counter({ n, rec }: { n: number; rec: number }) {
  return (
    <span className={cn("text-[11px]", n > rec ? "text-warning" : "text-muted")} aria-live="polite">
      {n}/{rec} recommended
    </span>
  );
}

/** Drawer for page SEO settings: title, meta description, social share image, noindex. Slug is shown read-only. */
export function PageSettingsPanel({ pageId, onClose, onSaved, onToast, aiEnabled = false }: PageSettingsPanelProps) {
  const [s, setS] = useState<PageSettings>(DEFAULT_PAGE_SETTINGS);
  const [meta, setMeta] = useState<{ slug: string | null } | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [pick, setPick] = useState(false);
  const [pending, start] = useTransition();
  const [status, setStatus] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const ids = { t: useId(), d: useId(), slug: useId() };

  useEffect(() => {
    let alive = true;
    getPageSettingsForEditor(pageId)
      .then((r) => {
        if (!alive) return;
        if (!r.ok) return setLoadErr(r.error);
        setS(r.settings);
        setMeta({ slug: r.slug });
      })
      .catch(() => alive && setLoadErr("Could not load the page settings"));
    return () => {
      alive = false;
    };
  }, [pageId]);

  const v = validatePageSettings(s);
  const imgErr = s.ogImage && !isSafeUrl(s.ogImage) ? "Use an https:// URL or a /path" : null;
  const say = (kind: "ok" | "err", text: string) => {
    setStatus({ kind, text });
    onToast?.({ kind, text });
  };
  const save = () => {
    if (!v.ok) return say("err", v.error);
    start(async () => {
      try {
        const r = await savePageSettings(pageId, v.settings);
        if (!r.ok) return say("err", r.error);
        say("ok", "Page settings saved");
        onSaved?.(r.settings);
      } catch (e) {
        say("err", e instanceof Error ? e.message : "Could not save");
      }
    });
  };
  const url = meta ? (meta.slug === null ? "/" : `/pages/${meta.slug}`) : "";
  const shownTitle = s.title.trim() || (meta?.slug ?? "Home");

  return (
    <Drawer
      title="Page settings"
      onClose={onClose}
      footer={
        <>
          <span role="status" aria-live="polite" className={`mr-auto text-sm ${status?.kind === "err" ? "text-danger" : "text-success"}`}>
            {status?.text}
          </span>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button variant="primary" onClick={save} loading={pending} disabled={!meta || !v.ok || !!imgErr}>
            Save settings
          </Button>
        </>
      }
    >
      {loadErr && <Alert tone="danger">{loadErr}</Alert>}
      <FieldShell id={ids.slug} label="Page URL" help="The slug is set when the page is created.">
        <Input id={ids.slug} value={url} readOnly aria-readonly="true" className="font-mono text-[13px]" />
      </FieldShell>

      <div className="relative">
        <AiSeoSuggest
          task="page.seo"
          enabled={aiEnabled}
          title={s.title || meta?.slug || "Home"}
          description={s.description}
          existing={s.description}
          onApply={(r) => setS((x) => ({ ...x, title: r.seoTitle.slice(0, 120), description: r.metaDescription.slice(0, 320) }))}
        />
      </div>

      <FieldShell id={ids.t} label="Page title" help="Shown in the browser tab and search results.">
        <Input id={ids.t} value={s.title} maxLength={120} onChange={(e) => setS((x) => ({ ...x, title: e.target.value }))} />
        <Counter n={s.title.length} rec={TITLE_RECOMMENDED} />
      </FieldShell>

      <FieldShell id={ids.d} label="Meta description" help="A short summary for search results.">
        <Textarea id={ids.d} rows={3} maxLength={320} value={s.description} onChange={(e) => setS((x) => ({ ...x, description: e.target.value }))} />
        <Counter n={s.description.length} rec={DESCRIPTION_RECOMMENDED} />
      </FieldShell>

      <fieldset className="space-y-2 border-0 p-0">
        <legend className="p-0 text-[13px] font-medium">Social share image</legend>
        <div className="flex items-center gap-3">
          <div className="flex h-16 w-28 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-surface-muted">
            {s.ogImage && !imgErr ? <img src={s.ogImage} alt="" className="h-full w-full object-cover" /> : <span className="text-[11px] text-muted">No image</span>}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => setPick(true)}>
              {s.ogImage ? "Replace" : "Choose image"}
            </Button>
            {s.ogImage && (
              <Button size="sm" variant="ghost" className="text-danger" onClick={() => setS((x) => ({ ...x, ogImage: "" }))}>
                Remove
              </Button>
            )}
          </div>
        </div>
        {imgErr && (
          <p role="alert" className="text-xs text-danger">
            {imgErr}
          </p>
        )}
        <p className="text-xs text-muted">Recommended 1200 x 630 px.</p>
      </fieldset>

      <div className="space-y-1">
        <Switch checked={s.noindex} onChange={(e) => setS((x) => ({ ...x, noindex: e.target.checked }))} label="Hide from search engines (noindex)" />
        <p className="text-xs text-muted">Adds a robots noindex tag to this page.</p>
      </div>

      <div className="rounded-lg border border-border bg-surface-muted/50 p-3" aria-label="Search result preview">
        <p className="truncate text-[15px] text-accent">{shownTitle}</p>
        <p className="truncate text-xs text-success">{url}</p>
        <p className="line-clamp-2 text-xs text-muted">{s.description || "No description set."}</p>
      </div>

      {pick && (
        <MediaPicker
          title="Social share image"
          onClose={() => setPick(false)}
          onSelect={(items) => {
            const p = items[0];
            if (p) setS((x) => ({ ...x, ogImage: p.url }));
          }}
        />
      )}
    </Drawer>
  );
}
