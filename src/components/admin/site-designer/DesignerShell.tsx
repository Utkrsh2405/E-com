"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { discardDrafts, publishDesign, saveDesignDraft } from "@/app/admin/design/header-footer/actions";
import { saveMenu } from "@/lib/navigation/actions";
import { Alert, Badge, Button, cn } from "@/components/ui";
import { navItemsSchema } from "@/lib/navigation/schema";
import { DEFAULT_FOOTER, footerConfigSchema } from "@/lib/site/footer-schema";
import {
  QUICK_STEPS, describeChanges, humanizeIssue, panelToRegion, summarizeChanges, type DesignDoc, type Destination, type PanelRef, type Tab,
} from "@/lib/site/header-editor";
import { DEFAULT_HEADER, headerConfigSchema } from "@/lib/site/header-schema";
import { DesignerCtx, IconButton, PanelShell, type Ctx } from "./controls";
import { ColumnsList, FooterLooks, FooterPanel } from "./FooterPanels";
import { HeaderPanel } from "./HeaderPanels";
import { initHistory, pushHistory, redoHistory, undoHistory } from "./history";
import { DIcon } from "./icons";
import { Preview, regionName, type Viewport } from "./Preview";

type Props = { initial: DesignDoc; published: DesignDoc; destinations: Destination[] };
type Toast = { id: number; text: string; undo?: () => void; tone: "ok" | "error" };

const sig = (v: unknown) => JSON.stringify(v);

const HEADER_PARTS: { region: string; label: string }[] = [
  { region: "announcement", label: "Announcement bar" }, { region: "logo", label: "Logo" }, { region: "menu", label: "Menu" }, { region: "search", label: "Search" },
  { region: "icons", label: "Account and cart" }, { region: "country", label: "Country picker" }, { region: "look", label: "Look and feel" },
];

function toPanel(tab: Tab, region: string): PanelRef {
  const m = /^column:(\d+)$/.exec(region);
  if (m) return { tab: "footer", panel: "column", index: Number(m[1]) };
  return { tab, panel: region } as PanelRef;
}

export function DesignerShell({ initial, published: publishedProp, destinations }: Props) {
  const [hist, setHist] = useState(() => initHistory(initial));
  const doc = hist.present;
  const [published, setPublished] = useState(publishedProp);
  const [tab, setTab] = useState<Tab>("header");
  const [sel, setSel] = useState<PanelRef | null>(null);
  const [viewport, setViewport] = useState<Viewport>("desktop");
  const [sheet, setSheet] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [lastDraft, setLastDraft] = useState({ header: sig(initial.header), footer: sig(initial.footer) });
  const [publishing, startPublish] = useTransition();
  const dialog = useRef<HTMLDialogElement>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /* ----- editing ----- */
  const update = useCallback<Ctx["update"]>((fn, opts) => {
    setHist((s) => {
      const d = structuredClone(s.present);
      fn(d);
      return pushHistory(s, d, Date.now(), opts?.step);
    });
  }, []);
  const undo = useCallback(() => setHist((s) => undoHistory(s)), []);
  const redo = useCallback(() => setHist((s) => redoHistory(s)), []);

  const notify = useCallback((text: string, undoFn?: () => void, tone: "ok" | "error" = "ok") => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ id: Date.now(), text, undo: undoFn, tone });
    toastTimer.current = setTimeout(() => setToast(null), undoFn ? 8000 : 5000);
  }, []);

  const select = useCallback((p: PanelRef | null) => {
    if (p) setTab(p.tab);
    setSel(p);
    if (p) setSheet(true);
  }, []);

  const switchTab = (t: Tab) => {
    setTab(t);
    setSel(null);
  };
  const activeSel = sel && sel.tab === tab ? sel : null;

  /* ----- validation in human language ----- */
  const { issues, headerOk, footerOk, menusOk } = useMemo(() => {
    const out: Record<string, string> = {};
    const put = (prefix: string, r: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) => {
      if (r.success || !r.error) return true;
      for (const i of r.error.issues) {
        const key = `${prefix}.${i.path.map(String).join(".")}`;
        if (!out[key]) out[key] = humanizeIssue(i.path, i.message);
      }
      return false;
    };
    const headerOk = put("header", headerConfigSchema.safeParse(doc.header));
    const footerOk = put("footer", footerConfigSchema.safeParse(doc.footer));
    const m1 = put("headerMenu", navItemsSchema.safeParse(doc.headerMenu));
    const m2 = put("footerMenu", navItemsSchema.safeParse(doc.footerMenu));
    return { issues: out, headerOk, footerOk, menusOk: m1 && m2 };
  }, [doc]);
  const valid = headerOk && footerOk && menusOk;
  const issueList = Object.values(issues);

  /* ----- dirty / saved state ----- */
  const changes = useMemo(() => summarizeChanges(published, doc), [published, doc]);
  const dirty = sig(doc) !== sig(published);
  const menusDirty = sig([doc.headerMenu, doc.footerMenu]) !== sig([published.headerMenu, published.footerMenu]);
  const needsPersist = sig(doc.header) !== lastDraft.header || sig(doc.footer) !== lastDraft.footer;
  const atRisk = (needsPersist && (headerOk || footerOk)) || menusDirty || publishing;

  /* ----- autosave draft (header/footer config). Menus are saved on publish. ----- */
  useEffect(() => {
    const hs = sig(doc.header);
    const fs = sig(doc.footer);
    const jobs: { kind: "header" | "footer"; cfg: unknown; s: string }[] = [];
    if (hs !== lastDraft.header && headerOk) jobs.push({ kind: "header", cfg: doc.header, s: hs });
    if (fs !== lastDraft.footer && footerOk) jobs.push({ kind: "footer", cfg: doc.footer, s: fs });
    if (!jobs.length) return;
    const t = setTimeout(async () => {
      setSaveState("saving");
      let ok = true;
      for (const j of jobs) {
        const res = await saveDesignDraft(j.kind, j.cfg).catch(() => ({ ok: false as const, error: "Network problem" }));
        if (res.ok) setLastDraft((l) => ({ ...l, [j.kind]: j.s }));
        else ok = false;
      }
      setSaveState(ok ? "saved" : "error");
    }, 1200);
    return () => clearTimeout(t);
  }, [doc.header, doc.footer, headerOk, footerOk, lastDraft]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (atRisk) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [atRisk]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "z") return;
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [undo, redo]);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (confirm && !d.open) d.showModal();
    if (!confirm && d.open) d.close();
  }, [confirm]);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent) => !(e.target as HTMLElement).closest?.("[data-more-menu]") && setMenuOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [menuOpen]);

  /* ----- actions ----- */
  const publish = () =>
    startPublish(async () => {
      try {
        if (sig(doc.headerMenu) !== sig(published.headerMenu)) {
          const fd = new FormData();
          fd.set("handle", "header");
          fd.set("items", JSON.stringify(doc.headerMenu));
          const r = await saveMenu(undefined, fd);
          if (r?.error) return notify(`Header menu: ${r.error}`, undefined, "error");
        }
        if (sig(doc.footerMenu) !== sig(published.footerMenu)) {
          const fd = new FormData();
          fd.set("handle", "footer");
          fd.set("items", JSON.stringify(doc.footerMenu));
          const r = await saveMenu(undefined, fd);
          if (r?.error) return notify(`Footer menu: ${r.error}`, undefined, "error");
        }
        if (sig(doc.header) !== sig(published.header) || sig(doc.header) !== lastDraft.header || lastDraft.header !== sig(published.header)) {
          const r = await publishDesign("header", doc.header);
          if (!r.ok) return notify(humanizeServerError(r.error), undefined, "error");
        }
        if (sig(doc.footer) !== sig(published.footer) || lastDraft.footer !== sig(published.footer)) {
          const r = await publishDesign("footer", doc.footer);
          if (!r.ok) return notify(humanizeServerError(r.error), undefined, "error");
        }
        setPublished(structuredClone(doc));
        setLastDraft({ header: sig(published.header) === sig(doc.header) ? sig(doc.header) : sig(doc.header), footer: sig(doc.footer) });
        setSaveState("idle");
        setConfirm(false);
        notify("Published. Your changes are live.");
      } catch {
        notify("Could not publish. Check your connection and try again.", undefined, "error");
      }
    });

  const discard = () => {
    update((d) => {
      d.header = structuredClone(published.header);
      d.footer = structuredClone(published.footer);
      d.headerMenu = structuredClone(published.headerMenu);
      d.footerMenu = structuredClone(published.footerMenu);
    }, { step: true });
    void discardDrafts();
    setLastDraft({ header: sig(published.header), footer: sig(published.footer) });
    notify("Changes discarded", undo);
  };
  const resetCurrent = () => {
    update((d) => {
      if (tab === "header") d.header = structuredClone(DEFAULT_HEADER);
      else d.footer = structuredClone(DEFAULT_FOOTER);
    }, { step: true });
    setSel(null);
    notify(`${tab === "header" ? "Header" : "Footer"} reset to the default design`, undo);
  };

  const ctx = useMemo<Ctx>(() => ({ doc, update, issues, destinations, select, notify, undo }), [doc, update, issues, destinations, select, notify, undo]);

  const parts: { region: string; label: string }[] =
    tab === "header"
      ? HEADER_PARTS
      : [
          ...doc.footer.columns.map((_, i) => ({ region: `column:${i}`, label: `Column ${i + 1}` })),
          { region: "social", label: "Social icons" }, { region: "payments", label: "Payment icons" }, { region: "copyright", label: "Copyright" }, { region: "look", label: "Look and feel" },
        ];
  const selectedRegion = panelToRegion(activeSel);

  return (
    <DesignerCtx.Provider value={ctx}>
      <div className="flex min-h-[640px] flex-col gap-3 lg:h-[calc(100dvh-7rem)]">
        {/* ===== Top bar ===== */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-border bg-surface px-3 py-2">
          <div role="radiogroup" aria-label="What are you editing?" className="flex rounded-lg bg-surface-muted p-0.5">
            {(["header", "footer"] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={tab === t}
                onClick={() => switchTab(t)}
                className={cn("rounded-md px-4 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring", tab === t ? "bg-surface text-text shadow-sm" : "text-muted hover:text-text")}
              >
                {t === "header" ? "Header" : "Footer"}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2" role="status" aria-live="polite">
            {dirty ? <Badge tone="warning">Unpublished changes</Badge> : <Badge tone="success">Saved</Badge>}
            <span className="hidden text-xs text-muted sm:inline">
              {saveState === "saving" ? "Saving draft…" : saveState === "error" ? "Could not save the draft" : menusDirty && dirty ? "Menu changes are saved when you publish" : saveState === "saved" && dirty ? "Draft saved" : ""}
            </span>
          </div>

          <div className="ml-auto flex items-center gap-1">
            <IconButton label="Undo (Ctrl+Z)" onClick={undo} disabled={!hist.past.length}>
              <DIcon name="undo" className="h-[18px] w-[18px]" />
            </IconButton>
            <IconButton label="Redo (Ctrl+Shift+Z)" onClick={redo} disabled={!hist.future.length}>
              <DIcon name="redo" className="h-[18px] w-[18px]" />
            </IconButton>
            <a href="/" target="_blank" rel="noopener noreferrer" className="hidden items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium text-muted hover:bg-surface-muted hover:text-text focus-visible:outline-2 focus-visible:outline-ring md:inline-flex">
              <DIcon name="eye" className="h-4 w-4" /> Preview as visitor
            </a>
            <div className="relative" data-more-menu>
              <IconButton label="More actions" onClick={() => setMenuOpen((o) => !o)}>
                <DIcon name="more" className="h-[18px] w-[18px]" />
              </IconButton>
              {menuOpen ? (
                <div role="menu" className="absolute right-0 top-full z-30 mt-1 w-56 rounded-lg border border-border bg-surface p-1 shadow-xl">
                  <button role="menuitem" type="button" onClick={() => { setMenuOpen(false); select({ tab, panel: "look" }); }} className="block w-full rounded-md px-3 py-2 text-left text-sm hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-ring">
                    Pick a look
                  </button>
                  <button role="menuitem" type="button" onClick={() => { setMenuOpen(false); resetCurrent(); }} className="block w-full rounded-md px-3 py-2 text-left text-sm hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-ring">
                    Reset {tab} to default
                  </button>
                  <button role="menuitem" type="button" disabled={!dirty && !needsPersist} onClick={() => { setMenuOpen(false); discard(); }} className="block w-full rounded-md px-3 py-2 text-left text-sm hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-40">
                    Discard changes
                  </button>
                  <a role="menuitem" href="/" target="_blank" rel="noopener noreferrer" className="block rounded-md px-3 py-2 text-sm hover:bg-surface-muted md:hidden">
                    Preview as visitor
                  </a>
                </div>
              ) : null}
            </div>
            <Button onClick={() => setConfirm(true)} disabled={!dirty || !valid || publishing} loading={publishing} title={!valid ? "Fix the highlighted problems first" : undefined}>
              Publish changes
            </Button>
          </div>
        </div>

        {/* ===== Body ===== */}
        <div className="grid grid-cols-1 min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(0,1fr)_380px]">
          {/* Preview */}
          <section aria-label="Preview" className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-border bg-surface-muted max-lg:pb-20">
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Parts you can edit">
                {parts.map((p) => (
                  <button
                    key={p.region}
                    type="button"
                    aria-pressed={selectedRegion === p.region}
                    onClick={() => select(toPanel(tab, p.region))}
                    className={cn("rounded-full border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring", selectedRegion === p.region ? "border-accent bg-accent text-accent-fg" : "border-border bg-surface hover:bg-surface-muted")}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <div role="radiogroup" aria-label="Preview size" className="flex rounded-lg border border-border bg-surface p-0.5">
                {(["desktop", "phone"] as const).map((v) => (
                  <button key={v} type="button" role="radio" aria-checked={viewport === v} onClick={() => setViewport(v)} className={cn("inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium focus-visible:outline-2 focus-visible:outline-ring", viewport === v ? "bg-surface-muted text-text" : "text-muted hover:text-text")}>
                    <DIcon name={v} className="h-3.5 w-3.5" /> {v === "desktop" ? "Desktop" : "Phone"}
                  </button>
                ))}
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-auto px-3 pb-4">
              <Preview doc={doc} tab={tab} viewport={viewport} selected={selectedRegion} onSelect={select} />
            </div>
          </section>

          {/* Panel (right on desktop, bottom sheet on phones) */}
          <aside
            aria-label="Editor"
            className={cn(
              "flex min-h-0 flex-col overflow-hidden rounded-xl border border-border bg-surface",
              "max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-40 max-lg:rounded-b-none max-lg:shadow-[0_-8px_30px_rgba(0,0,0,.18)]",
              sheet ? "max-lg:max-h-[72dvh]" : "max-lg:max-h-16",
            )}
          >
            <button
              type="button"
              onClick={() => setSheet((s) => !s)}
              aria-expanded={sheet}
              className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 text-left lg:hidden"
            >
              <span className="flex items-center gap-2 text-sm font-semibold">
                <span aria-hidden className="h-1 w-8 rounded-full bg-border" />
                {activeSel ? (regionName(selectedRegion) || "Edit") : "Edit your " + tab}
              </span>
              <DIcon name={sheet ? "down" : "up"} className="h-4 w-4 text-muted" />
            </button>
            <div className={cn("min-h-0 flex-1 overflow-y-auto p-4", !sheet && "max-lg:hidden")}>
              {!valid ? (
                <div className="mb-4">
                  <Alert tone="danger" title="Fix this before you publish">
                    <ul className="list-disc space-y-0.5 pl-4">
                      {issueList.slice(0, 3).map((m) => (
                        <li key={m}>{m}</li>
                      ))}
                      {issueList.length > 3 ? <li>and {issueList.length - 3} more</li> : null}
                    </ul>
                  </Alert>
                </div>
              ) : null}
              {activeSel ? (
                <div key={panelToRegion(activeSel) ?? ""}>
                  {activeSel.tab === "header" ? <HeaderPanel panel={activeSel.panel} /> : <FooterPanel panel={activeSel.panel} index={activeSel.panel === "column" ? activeSel.index : undefined} />}
                </div>
              ) : (
                <Overview tab={tab} onPick={select} announcementOn={doc.header.announcement.enabled} />
              )}
            </div>
          </aside>
        </div>
      </div>

      {/* ===== Publish confirmation ===== */}
      <dialog
        ref={dialog}
        onClose={() => setConfirm(false)}
        aria-labelledby="publish-title"
        className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-xl border border-border bg-surface p-0 text-text shadow-2xl backdrop:bg-black/40"
      >
        <div className="space-y-4 p-5">
          <h2 id="publish-title" className="text-lg font-semibold tracking-tight">
            Publish your changes?
          </h2>
          <p className="text-sm text-muted">{describeChanges(changes.length ? changes : dirty ? ["other settings"] : [])}</p>
          <p className="text-sm text-muted">They go live on your store right away. You can still change them later.</p>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <a href="/" target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-accent hover:underline">
              Preview as visitor
            </a>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setConfirm(false)}>
                Keep editing
              </Button>
              <Button onClick={publish} loading={publishing} autoFocus>
                Publish changes
              </Button>
            </div>
          </div>
        </div>
      </dialog>

      {/* ===== Toast ===== */}
      <div role="status" aria-live="polite" className="pointer-events-none fixed bottom-20 left-1/2 z-50 -translate-x-1/2 lg:bottom-6">
        {toast ? (
          <div className={cn("pointer-events-auto flex items-center gap-3 rounded-lg px-4 py-2.5 text-sm shadow-xl", toast.tone === "ok" ? "bg-text text-surface" : "bg-danger text-danger-foreground")}>
            <span>{toast.text}</span>
            {toast.undo ? (
              <button type="button" onClick={() => { toast.undo?.(); setToast(null); }} className="rounded px-1.5 py-0.5 font-semibold underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-white">
                Undo
              </button>
            ) : null}
            <button type="button" aria-label="Dismiss" onClick={() => setToast(null)} className="rounded p-0.5 opacity-70 hover:opacity-100 focus-visible:outline-2 focus-visible:outline-white">
              <DIcon name="close" className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : null}
      </div>
    </DesignerCtx.Provider>
  );
}

function humanizeServerError(e: string): string {
  if (/too many/i.test(e)) return "You are saving very quickly. Wait a moment and try again.";
  if (/forbidden|permission/i.test(e)) return "You do not have permission to publish changes.";
  return `Could not publish: ${e}`;
}

/** What the panel shows when nothing is selected: a friendly nudge plus the five things most people change first. */
function Overview({ tab, onPick, announcementOn }: { tab: Tab; onPick: (p: PanelRef) => void; announcementOn: boolean }) {
  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-dashed border-border bg-surface-muted/60 p-4 text-center">
        <span aria-hidden className="mx-auto mb-2 inline-flex h-10 w-10 items-center justify-center rounded-full bg-surface text-accent shadow-sm">
          <DIcon name="cursor" className="h-5 w-5" />
        </span>
        <h2 className="text-base font-semibold tracking-tight">Click any part of the preview to change it</h2>
        <p className="mt-1 text-sm text-muted">Hover to see what you can edit. Your changes are saved as a draft until you publish.</p>
      </div>

      <section aria-labelledby="quick-setup">
        <h3 id="quick-setup" className="mb-2 text-sm font-semibold">
          Quick setup
        </h3>
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border">
          {QUICK_STEPS.map((s, i) => (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => onPick(toPanel(s.tab, s.region ?? "look"))}
                className="flex w-full items-center gap-3 px-3 py-3 text-left transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
              >
                <span aria-hidden className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-muted text-xs font-semibold text-muted">
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{s.label}</span>
                  <span className="block truncate text-xs text-muted">{s.hint}</span>
                </span>
                {s.id === "announcement" ? <Badge tone={announcementOn ? "success" : "neutral"}>{announcementOn ? "On" : "Off"}</Badge> : null}
                <DIcon name="up" className="h-4 w-4 rotate-90 text-muted" />
              </button>
            </li>
          ))}
        </ul>
      </section>

      {tab === "footer" ? (
        <section aria-labelledby="cols">
          <h3 id="cols" className="mb-2 text-sm font-semibold">
            Footer columns
          </h3>
          <ColumnsList />
        </section>
      ) : (
        <section aria-labelledby="ann">
          <h3 id="ann" className="mb-2 text-sm font-semibold">
            Announcement bar
          </h3>
          <div className="flex items-center justify-between gap-3 rounded-xl border border-border p-3">
            <div className="flex items-center gap-2">
              <DIcon name="megaphone" className="h-5 w-5 text-muted" />
              <Badge tone={announcementOn ? "success" : "neutral"}>{announcementOn ? "On" : "Off"}</Badge>
            </div>
            <Link href="/admin/design/announcement" className="text-sm font-medium text-accent hover:underline">
              Manage
            </Link>
          </div>
        </section>
      )}
      {tab === "footer" ? null : <span hidden>{PanelShell.name}</span>}
    </div>
  );
}

export { FooterLooks };
