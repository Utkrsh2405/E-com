"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { saveAnnouncement } from "@/app/admin/design/announcement/actions";
import { Alert, Button, Card, CardBody, CardHeader, Input, Switch } from "@/components/ui";
import {
  announcementSchema,
  contrastRatio,
  describeSchedule,
  IDEAS,
  isoToIstInput,
  istInputToIso,
  MAX_MESSAGES,
  newMessageId,
  PRESETS,
  resolveColors,
  type AnnouncementConfig,
  type AnnouncementMessage,
  type PresetId,
} from "@/lib/site/announcement";
import { MessageRow, messageError, type LinkOption } from "./MessageRow";
import { Preview } from "./Preview";

export type { LinkOption };
type Toast = { id: number; tone: "ok" | "error"; text: string; undo?: () => void };

const blank = (): AnnouncementMessage => ({ id: newMessageId(), text: "" });
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function AnnouncementEditor({ initial, options, imported }: { initial: AnnouncementConfig; options: LinkOption[]; imported: boolean }) {
  const [cfg, setCfg] = useState<AnnouncementConfig>(initial);
  const [saved, setSaved] = useState<AnnouncementConfig>(initial);
  const [showErrors, setShowErrors] = useState(false);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [pending, start] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirty = !same(cfg, saved);

  const say = useCallback((t: Omit<Toast, "id">) => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ ...t, id: Date.now() });
    timer.current = setTimeout(() => setToast(null), t.undo ? 9000 : 5000);
  }, []);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const patch = (p: Partial<AnnouncementConfig>) => setCfg((c) => ({ ...c, ...p }));
  const patchMsg = (id: string, p: Partial<AnnouncementMessage>) => setCfg((c) => ({ ...c, messages: c.messages.map((m) => (m.id === id ? { ...m, ...p } : m)) }));

  const addMessage = (text = "") => {
    const m = { ...blank(), text };
    setFocusId(m.id);
    setCfg((c) => (c.messages.length >= MAX_MESSAGES ? c : { ...c, messages: [...c.messages, m] }));
  };
  const toggle = (on: boolean) => {
    if (on && cfg.messages.length === 0) {
      const m = blank();
      setFocusId(m.id);
      setCfg((c) => ({ ...c, enabled: true, messages: [m] }));
    } else patch({ enabled: on });
  };
  const remove = (i: number) => {
    const m = cfg.messages[i];
    setCfg((c) => ({ ...c, messages: c.messages.filter((x) => x.id !== m.id) }));
    say({ tone: "ok", text: "Message deleted.", undo: () => setCfg((c) => { const next = [...c.messages]; next.splice(Math.min(i, next.length), 0, m); return { ...c, messages: next.slice(0, MAX_MESSAGES) }; }) });
  };
  const move = (from: number, to: number) =>
    setCfg((c) => {
      if (to < 0 || to >= c.messages.length || from === to) return c;
      const next = [...c.messages];
      next.splice(to, 0, next.splice(from, 1)[0]);
      return { ...c, messages: next };
    });

  const colors = resolveColors(cfg.style);
  const ratio = contrastRatio(colors.bg, colors.text);
  const schedOn = !!(cfg.startsAt || cfg.endsAt);
  const cdOn = !!cfg.countdown?.enabled;
  const invalid = useMemo(() => cfg.enabled && cfg.messages.some((m) => messageError(m)), [cfg]);

  const save = () => {
    setShowErrors(true);
    if (invalid) return say({ tone: "error", text: "Fix the highlighted message first." });
    // Empty optional strings are dropped so the stored config stays tidy.
    const clean: AnnouncementConfig = {
      ...cfg,
      messages: cfg.messages.map((m) => ({ id: m.id, text: m.text.trim(), ...(m.emoji?.trim() ? { emoji: m.emoji.trim() } : {}), ...(m.linkHref ? { linkHref: m.linkHref.trim(), linkLabel: m.linkLabel?.trim() || "Learn more" } : {}) })),
      startsAt: cfg.startsAt || undefined,
      endsAt: cfg.endsAt || undefined,
      countdown: cfg.countdown?.enabled ? cfg.countdown : undefined,
    };
    const parsed = announcementSchema.safeParse(clean);
    if (!parsed.success) return say({ tone: "error", text: parsed.error.issues[0]?.message ?? "Something is not right." });
    const previous = saved;
    start(async () => {
      const r = await saveAnnouncement(parsed.data).catch(() => null);
      if (!r || !r.ok) return say({ tone: "error", text: r ? r.error : "Could not save. Check your connection and try again." });
      setSaved(r.config);
      setCfg(r.config);
      setShowErrors(false);
      say({
        tone: "ok",
        text: r.config.enabled ? "Saved. Your bar is live." : "Saved. The bar is turned off.",
        undo: async () => {
          const u = await saveAnnouncement(previous, "undo").catch(() => null);
          if (u && u.ok) {
            setSaved(u.config);
            setCfg(u.config);
            say({ tone: "ok", text: "Changes undone." });
          } else say({ tone: "error", text: "Could not undo. Please try again." });
        },
      });
    });
  };

  const presetIds = Object.keys(PRESETS) as Exclude<PresetId, "custom">[];
  const empty = !cfg.enabled && cfg.messages.length === 0;

  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-28">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-text sm:text-3xl">Announcement bar</h1>
          <p className="mt-1 max-w-md text-sm text-muted">A thin message at the very top of every page - great for sales, free shipping and news.</p>
        </div>
        <div className="flex items-center gap-3 rounded-xl border border-border bg-surface px-4 py-3">
          <Switch checked={cfg.enabled} onChange={(e) => toggle(e.target.checked)} aria-label="Show the announcement bar" />
          <span className={`text-sm font-semibold ${cfg.enabled ? "text-success" : "text-muted"}`}>{cfg.enabled ? "On" : "Off"}</span>
        </div>
      </header>

      {imported && same(cfg, initial) ? (
        <Alert tone="info" title="We found your existing bar">
          It came from your header settings. Press Save to manage it here from now on.
        </Alert>
      ) : null}

      <div className="sticky top-2 z-10"><Preview config={cfg} /></div>

      {empty ? (
        <Card>
          <CardBody>
            <div className="flex flex-col items-center gap-3 py-6 text-center">
              <span aria-hidden="true" className="text-3xl">📣</span>
              <h2 className="text-lg font-semibold text-text">Turn on to add your first message</h2>
              <p className="max-w-sm text-sm text-muted">Tell visitors about a sale, free shipping or something new. It takes under a minute.</p>
              <Button variant="primary" size="lg" onClick={() => toggle(true)}>Add a message</Button>
            </div>
          </CardBody>
        </Card>
      ) : (
        <>
          <Card>
            <CardHeader title="Messages" description={cfg.messages.length > 1 ? "These take turns automatically. Drag to change the order." : "Add more than one and they will take turns."} />
            <CardBody>
              <ul className="space-y-3" aria-label="Messages">
                {cfg.messages.map((m, i) => (
                  <MessageRow
                    key={m.id}
                    message={m}
                    index={i}
                    count={cfg.messages.length}
                    options={options}
                    showErrors={showErrors}
                    autoFocus={focusId === m.id}
                    onChange={(p) => patchMsg(m.id, p)}
                    onRemove={() => remove(i)}
                    onMove={(d) => move(i, i + d)}
                    dragging={dragId === m.id}
                    dragProps={{
                      draggable: cfg.messages.length > 1,
                      onDragStart: (e) => {
                        if ((e.target as HTMLElement).closest("input,select,button")) return e.preventDefault();
                        setDragId(m.id);
                        e.dataTransfer.effectAllowed = "move";
                      },
                      onDragOver: (e) => dragId && e.preventDefault(),
                      onDrop: (e) => {
                        e.preventDefault();
                        const from = cfg.messages.findIndex((x) => x.id === dragId);
                        if (from >= 0) move(from, i);
                        setDragId(null);
                      },
                      onDragEnd: () => setDragId(null),
                    }}
                  />
                ))}
              </ul>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button variant="secondary" onClick={() => addMessage()} disabled={cfg.messages.length >= MAX_MESSAGES}>
                  Add another message
                </Button>
                {cfg.messages.length >= MAX_MESSAGES ? <span className="text-xs text-muted">That is the maximum of {MAX_MESSAGES}.</span> : null}
              </div>
              <div className="mt-5">
                <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">Need ideas?</p>
                <div className="flex flex-wrap gap-2">
                  {IDEAS.map((idea) => (
                    <button
                      key={idea}
                      type="button"
                      onClick={() => {
                        const target = [...cfg.messages].reverse().find((m) => !m.text.trim());
                        if (target) {
                          patchMsg(target.id, { text: idea });
                          setFocusId(target.id);
                        } else addMessage(idea);
                      }}
                      className="rounded-full border border-border bg-surface px-3 py-1.5 text-sm text-text hover:border-accent hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      {idea}
                    </button>
                  ))}
                </div>
              </div>
              {cfg.messages.length > 1 ? (
                <div className="mt-5 flex items-center gap-3 border-t border-border pt-4">
                  <label htmlFor="rot" className="text-sm text-text">Switch message every</label>
                  <Input id="rot" type="number" min={3} max={15} value={cfg.rotateEverySeconds} onChange={(e) => patch({ rotateEverySeconds: Math.min(15, Math.max(3, Math.round(Number(e.target.value) || 5))) })} className="w-20" />
                  <span className="text-sm text-muted">seconds</span>
                </div>
              ) : null}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Look" description="Pick the colours that suit your brand." />
            <CardBody>
              <div role="radiogroup" aria-label="Colour" className="grid grid-cols-3 gap-3 sm:grid-cols-6">
                {presetIds.map((id) => {
                  const p = PRESETS[id];
                  const on = cfg.style.preset === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => patch({ style: { preset: id } })}
                      className={`group rounded-xl border-2 p-1.5 text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${on ? "border-accent" : "border-transparent hover:border-border-strong"}`}
                    >
                      <span style={{ backgroundColor: p.bg, color: p.text }} className="flex h-12 items-center justify-center rounded-lg border border-black/10 text-sm font-semibold">Aa</span>
                      <span className="mt-1 block text-xs text-text">{p.label}</span>
                    </button>
                  );
                })}
              </div>
              <div className="mt-4">
                <button
                  type="button"
                  aria-expanded={cfg.style.preset === "custom"}
                  onClick={() => patch({ style: cfg.style.preset === "custom" ? { preset: "dark" } : { preset: "custom", bg: colors.bg, text: colors.text } })}
                  className="text-sm font-medium text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  {cfg.style.preset === "custom" ? "Use a ready-made colour instead" : "Custom colours"}
                </button>
                {cfg.style.preset === "custom" ? (
                  <div className="mt-3 flex flex-wrap items-center gap-6">
                    {([["bg", "Background"], ["text", "Text"]] as const).map(([k, label]) => (
                      <label key={k} className="flex items-center gap-2 text-sm text-text">
                        <input
                          type="color"
                          aria-label={`${label} colour`}
                          value={cfg.style[k] ?? colors[k]}
                          onChange={(e) => patch({ style: { ...cfg.style, preset: "custom", [k]: e.target.value } })}
                          className="h-9 w-12 cursor-pointer rounded border border-border bg-transparent p-0.5"
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                ) : null}
                {cfg.style.preset === "custom" && ratio < 4.5 ? (
                  <div className="mt-3">
                    <Alert tone="warning" title="Hard to read">
                      These two colours are too close together ({ratio.toFixed(1)} to 1). Try a lighter or darker text colour.
                    </Alert>
                  </div>
                ) : null}
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Options" />
            <CardBody>
              <div className="divide-y divide-border">
                <div className="flex items-center justify-between gap-4 pb-4">
                  <div>
                    <p className="text-sm font-medium text-text">Let visitors close it</p>
                    <p className="text-xs text-muted">Adds a small X. It stays hidden until your messages change.</p>
                  </div>
                  <Switch checked={cfg.dismissible} onChange={(e) => patch({ dismissible: e.target.checked })} aria-label="Let visitors close it" />
                </div>

                <fieldset className="py-4">
                  <legend className="text-sm font-medium text-text">Show on</legend>
                  <div className="mt-2 inline-flex rounded-lg bg-surface-muted p-0.5 text-sm">
                    {([["all", "Every page"], ["home", "Home page only"]] as const).map(([v, label]) => (
                      <label key={v} className={`cursor-pointer rounded-md px-3 py-1.5 font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring ${cfg.showOn === v ? "bg-surface text-text shadow-sm" : "text-muted hover:text-text"}`}>
                        <input type="radio" name="showOn" value={v} checked={cfg.showOn === v} onChange={() => patch({ showOn: v })} className="sr-only" />
                        {label}
                      </label>
                    ))}
                  </div>
                </fieldset>

                <div className="py-4">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-text">Schedule it</p>
                      <p className="text-xs text-muted">Choose when it starts and stops showing.</p>
                    </div>
                    <Switch checked={schedOn} onChange={(e) => patch(e.target.checked ? { startsAt: new Date(Math.ceil(Date.now() / 3600000) * 3600000).toISOString() } : { startsAt: undefined, endsAt: undefined })} aria-label="Schedule it" />
                  </div>
                  {schedOn ? (
                    <div className="mt-3 space-y-3">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="block text-xs text-muted">
                          Starts
                          <Input type="datetime-local" className="mt-1" value={isoToIstInput(cfg.startsAt)} onChange={(e) => patch({ startsAt: istInputToIso(e.target.value) || undefined })} />
                        </label>
                        <label className="block text-xs text-muted">
                          Ends
                          <Input type="datetime-local" className="mt-1" value={isoToIstInput(cfg.endsAt)} onChange={(e) => patch({ endsAt: istInputToIso(e.target.value) || undefined })} />
                        </label>
                      </div>
                      <p className="text-sm text-text" aria-live="polite">{describeSchedule(cfg.startsAt, cfg.endsAt)}</p>
                      {cfg.startsAt && cfg.endsAt && Date.parse(cfg.endsAt) <= Date.parse(cfg.startsAt) ? (
                        <p role="alert" className="text-sm text-danger">The end needs to be after the start.</p>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                <div className="pt-4">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-text">Countdown timer</p>
                      <p className="text-xs text-muted">Shows time left, like &quot;Sale ends in 02:14:09&quot;.</p>
                    </div>
                    <Switch
                      checked={cdOn}
                      onChange={(e) => patch({ countdown: { enabled: e.target.checked, endsAt: cfg.countdown?.endsAt ?? cfg.endsAt ?? "", label: cfg.countdown?.label ?? "Sale ends in" } })}
                      aria-label="Countdown timer"
                    />
                  </div>
                  {cdOn && cfg.countdown ? (
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <label className="block text-xs text-muted">
                        Ends at
                        <Input type="datetime-local" className="mt-1" value={isoToIstInput(cfg.countdown.endsAt)} onChange={(e) => patch({ countdown: { ...cfg.countdown!, endsAt: istInputToIso(e.target.value) } })} />
                        <span className="mt-1 block">India time</span>
                      </label>
                      <label className="block text-xs text-muted">
                        Words before the timer
                        <Input className="mt-1" maxLength={40} value={cfg.countdown.label} onChange={(e) => patch({ countdown: { ...cfg.countdown!, label: e.target.value } })} />
                      </label>
                    </div>
                  ) : null}
                </div>
              </div>
            </CardBody>
          </Card>
        </>
      )}

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface/95 backdrop-blur supports-[backdrop-filter]:bg-surface/80">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <p className="text-sm text-muted" role="status" aria-live="polite">
            {pending ? "Saving..." : dirty ? "You have unsaved changes" : "All changes saved"}
          </p>
          <Button variant="primary" size="lg" loading={pending} disabled={!dirty && !imported} onClick={save}>
            Save
          </Button>
        </div>
      </div>

      {toast ? (
        <div role="status" aria-live="polite" className="fixed inset-x-4 bottom-20 z-30 mx-auto flex max-w-md items-center justify-between gap-4 rounded-xl bg-neutral-900 px-4 py-3 text-sm text-white shadow-lg">
          <span className={toast.tone === "error" ? "text-red-300" : ""}>{toast.text}</span>
          <span className="flex items-center gap-2">
            {toast.undo ? (
              <button type="button" onClick={() => { const u = toast.undo; setToast(null); u?.(); }} className="font-semibold underline underline-offset-2 hover:no-underline focus-visible:outline-2 focus-visible:outline-white">
                Undo
              </button>
            ) : null}
            <button type="button" aria-label="Dismiss message" onClick={() => setToast(null)} className="text-white/70 hover:text-white">×</button>
          </span>
        </div>
      ) : null}
    </div>
  );
}
