"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useTransition } from "react";
import { Overlay } from "@/components/admin/page-editor/simple/Overlay";
import { Alert, Badge, Button, ButtonLink, Checkbox, cn } from "@/components/ui";
import { applyTemplate, undoTemplate } from "@/lib/templates/actions";
import { PAGE_LABEL, TEMPLATE_GROUPS, TEMPLATE_PAGES, type TemplateGroup, type TemplatePage } from "@/lib/templates/types";

type Item = { id: string; name: string; sells: string; group: TemplateGroup; summary: string; colors: string[] };
type Last = { id: string; template: string; name: string } | null;

const chip = (on: boolean) =>
  cn("inline-flex h-9 items-center rounded-full border px-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring", on ? "border-accent bg-accent text-accent-foreground" : "border-border-strong text-text hover:bg-surface-2");

export function TemplateGallery({ templates, existing, last }: { templates: Item[]; existing: TemplatePage[]; last: Last }) {
  const router = useRouter();
  const [group, setGroup] = useState<TemplateGroup | "All">("All");
  const [preview, setPreview] = useState<Item | null>(null);
  const [using, setUsing] = useState<Item | null>(null);
  const [undoing, setUndoing] = useState(false);
  const [done, setDone] = useState("");
  const shown = templates.filter((t) => group === "All" || t.group === group);
  const closePreview = useCallback(() => setPreview(null), []);
  const closeUse = useCallback(() => setUsing(null), []);
  const closeUndo = useCallback(() => setUndoing(false), []);
  const finish = (message: string) => {
    setDone(message);
    setUsing(null);
    setPreview(null);
    setUndoing(false);
    window.scrollTo({ top: 0 });
    router.refresh();
  };

  return (
    <>
      {done && (
        <Alert tone="success" title={done} className="mb-4">
          <a href="/" target="_blank" rel="noopener" className="font-medium underline underline-offset-4">View your store</a>
        </Alert>
      )}
      {last && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface px-5 py-4">
          <p className="text-sm text-text"><strong className="font-semibold">{last.name}</strong> was the last template you used. Your design from before it is saved.</p>
          <div className="flex flex-wrap gap-2">
            <ButtonLink href="/admin/pages">Edit pages</ButtonLink>
            <Button variant="secondary" onClick={() => setUndoing(true)}>Go back to previous design</Button>
          </div>
        </div>
      )}

      <div role="group" aria-label="Filter templates" className="mb-6 flex flex-wrap gap-2">
        {(["All", ...TEMPLATE_GROUPS] as const).map((g) => (
          <button key={g} type="button" aria-pressed={group === g} onClick={() => setGroup(g)} className={chip(group === g)}>{g}</button>
        ))}
      </div>

      <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
        {shown.map((t) => (
          <li key={t.id} className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-surface transition-shadow hover:shadow-float">
            <button type="button" onClick={() => setPreview(t)} aria-label={`Preview ${t.name}`} className="relative block aspect-[4/3] w-full overflow-hidden border-b border-border bg-surface-2 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-ring">
              {/* eslint-disable-next-line @next/next/no-img-element -- small local file, already compressed */}
              <img src={`/theme/templates/${t.id}/home.webp`} alt="" width={640} height={1600} loading="lazy" className="h-full w-full object-cover object-top transition-[object-position] duration-[2500ms] ease-in-out group-hover:object-bottom motion-reduce:transition-none" />
            </button>
            <div className="flex flex-1 flex-col p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-text">{t.name}</h2>
                  <p className="text-sm text-muted">{t.sells}</p>
                </div>
                <span className="flex shrink-0 -space-x-1.5 pt-1" aria-hidden="true">
                  {t.colors.map((c) => <span key={c} className="h-6 w-6 rounded-full border-2 border-surface" style={{ background: c }} />)}
                </span>
              </div>
              <p className="mt-3 flex-1 text-sm text-text">{t.summary}</p>
              {last?.template === t.id && <p className="mt-3"><Badge tone="success">Last used</Badge></p>}
              <div className="mt-5 grid grid-cols-2 gap-2">
                <Button variant="secondary" onClick={() => setPreview(t)}>Preview</Button>
                <Button onClick={() => setUsing(t)} aria-label={`Use ${t.name}`}>Use this</Button>
              </div>
            </div>
          </li>
        ))}
      </ul>

      {preview && <PreviewDialog item={preview} onClose={closePreview} onUse={() => setUsing(preview)} />}
      {using && <UseDialog item={using} existing={existing} onClose={closeUse} onDone={() => finish(`${using.name} is live on your store.`)} />}
      {undoing && last && <UndoDialog last={last} onClose={closeUndo} onDone={() => finish("Your previous design is back.")} />}
    </>
  );
}

function PreviewDialog({ item, onClose, onUse }: { item: Item; onClose: () => void; onUse: () => void }) {
  const [page, setPage] = useState<TemplatePage>("home");
  const [phone, setPhone] = useState(false);
  const [loading, setLoading] = useState(true);
  const show = useCallback(
    (p: TemplatePage) => {
      if (p === page) return;
      setLoading(true);
      setPage(p);
    },
    [page],
  );
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      const next = TEMPLATE_PAGES.find((p) => p === e.data?.templatePage);
      if (e.origin === location.origin && next) show(next);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [show]);
  return (
    <Overlay title={`${item.name} preview`} variant="full" onClose={onClose}>
      <div className="flex h-full flex-col">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div role="group" aria-label="Page" className="flex max-w-full gap-1 overflow-x-auto">
            {TEMPLATE_PAGES.map((p) => (
              <button key={p} type="button" aria-pressed={p === page} onClick={() => show(p)} className={cn("h-9 shrink-0 rounded-lg px-3 text-sm font-medium focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring", p === page ? "bg-accent-soft text-accent-soft-foreground" : "text-text hover:bg-surface-2")}>{PAGE_LABEL[p]}</button>
            ))}
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" aria-pressed={phone} onClick={() => setPhone(!phone)} className="hidden sm:inline-flex">{phone ? "Show desktop" : "Show phone"}</Button>
            <Button onClick={onUse}>Use this</Button>
          </div>
        </div>
        <div className="relative flex min-h-0 flex-1 justify-center bg-surface-2" aria-busy={loading}>
          {loading && <p role="status" className="absolute top-10 text-sm text-muted">Loading preview…</p>}
          <iframe
            key={page}
            title={`${item.name}, ${PAGE_LABEL[page]} page`}
            src={`/template-preview/${item.id}/${page}`}
            onLoad={() => setLoading(false)}
            className={cn("relative h-full bg-surface", phone ? "w-full max-w-[390px] border-x border-border" : "w-full", loading && "opacity-0")}
          />
        </div>
      </div>
    </Overlay>
  );
}

function UseDialog({ item, existing, onClose, onDone }: { item: Item; existing: TemplatePage[]; onClose: () => void; onDone: () => void }) {
  const [pages, setPages] = useState<TemplatePage[]>([...TEMPLATE_PAGES]);
  const [look, setLook] = useState(true);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const nothing = !pages.length && !look;
  const close = useCallback(() => {
    if (!pending) onClose();
  }, [pending, onClose]);
  const go = () =>
    start(async () => {
      setError("");
      const r = await applyTemplate({ id: item.id, pages, look }).catch(() => ({ ok: false as const, error: "We couldn't reach the server. Check your connection and try again." }));
      if (r.ok) onDone();
      else setError(r.error);
    });
  return (
    <Overlay
      title={`Use ${item.name}`}
      size="max-w-lg"
      z={110}
      onClose={close}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={close} disabled={pending}>Cancel</Button>
          <Button onClick={go} loading={pending} disabled={nothing}>Publish to my store</Button>
        </div>
      }
    >
      <div className="space-y-5 p-5 text-sm text-text">
        <p>This goes live straight away. Your current design is saved first, so you can go back with one click.</p>
        <fieldset>
          <legend className="mb-2 font-semibold">Pages</legend>
          <ul className="space-y-2.5">
            {TEMPLATE_PAGES.map((p) => (
              <li key={p} className="flex items-center justify-between gap-3">
                <Checkbox label={PAGE_LABEL[p]} checked={pages.includes(p)} disabled={pending} onChange={(e) => setPages(e.target.checked ? [...pages, p] : pages.filter((x) => x !== p))} />
                <span className="text-muted">{existing.includes(p) ? "Replaces yours" : "New"}</span>
              </li>
            ))}
          </ul>
        </fieldset>
        <fieldset>
          <legend className="mb-2 font-semibold">Look</legend>
          <Checkbox label="Colors, fonts, buttons, header and footer" checked={look} disabled={pending} onChange={(e) => setLook(e.target.checked)} />
          <p className="mt-2 text-muted">Your logo, products and menu links stay. Links to the new pages are added to your menus if they&apos;re missing.</p>
        </fieldset>
        {error && <Alert tone="danger">{error}</Alert>}
      </div>
    </Overlay>
  );
}

function UndoDialog({ last, onClose, onDone }: { last: NonNullable<Last>; onClose: () => void; onDone: () => void }) {
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const close = useCallback(() => {
    if (!pending) onClose();
  }, [pending, onClose]);
  const go = () =>
    start(async () => {
      setError("");
      const r = await undoTemplate(last.id).catch(() => ({ ok: false as const, error: "We couldn't reach the server. Check your connection and try again." }));
      if (r.ok) onDone();
      else setError(r.error);
    });
  return (
    <Overlay
      title="Go back to your previous design?"
      size="max-w-lg"
      onClose={close}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={close} disabled={pending}>Cancel</Button>
          <Button onClick={go} loading={pending}>Go back</Button>
        </div>
      }
    >
      <div className="space-y-4 p-5 text-sm text-text">
        <p>Your pages, colors, header and footer return to how they were before {last.name}. Pages that {last.name} added are unpublished, not deleted.</p>
        <p>Changes you made to those pages since then stay in each page&apos;s version history.</p>
        {error && <Alert tone="danger">{error}</Alert>}
      </div>
    </Overlay>
  );
}
