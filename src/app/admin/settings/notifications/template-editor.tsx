"use client";

import { useMemo, useRef, useState } from "react";
import { Alert, Badge, Button, Card, CardBody, CardHeader, Field, Input, Switch, Textarea, cn } from "@/components/ui";
import { DEFAULT_TEMPLATES, SAMPLE_VARS, TEMPLATE_LABELS, TEMPLATE_NAMES, TEMPLATE_VARS, renderDef, validateTemplate, type TemplateDef, type TemplateName } from "@/lib/notifications/render";
import { resetTemplate, saveTemplate, sendTestEmail, type Result } from "./actions";

export function TemplateEditor({ initial }: { initial: Record<TemplateName, TemplateDef> }) {
  const [saved, setSaved] = useState(initial);
  const [drafts, setDrafts] = useState(initial);
  const [name, setName] = useState<TemplateName>(TEMPLATE_NAMES[0]);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  const d = drafts[name];
  const dirty = (n: TemplateName) => JSON.stringify(drafts[n]) !== JSON.stringify(saved[n]);
  const errors = useMemo(() => validateTemplate(name, d), [name, d]);
  const preview = useMemo(() => renderDef(name, d, SAMPLE_VARS), [name, d]);
  const patch = (p: Partial<TemplateDef>) => setDrafts((s) => ({ ...s, [name]: { ...s[name], ...p } }));

  async function run(kind: string, fn: () => Promise<Result>, after?: () => void) {
    setBusy(kind);
    setMsg(null);
    try {
      const r = await fn();
      setMsg(r.ok ? { tone: "success", text: r.message ?? "Done." } : { tone: "danger", text: r.error });
      if (r.ok) after?.();
    } catch {
      setMsg({ tone: "danger", text: "Something went wrong." });
    }
    setBusy(null);
  }

  function insert(v: string) {
    const el = wrapRef.current?.querySelector<HTMLTextAreaElement>("textarea") ?? null;
    const tok = `{{${v}}}`;
    if (!el) return patch({ body: d.body + tok });
    const s = el.selectionStart ?? d.body.length;
    const e = el.selectionEnd ?? s;
    patch({ body: d.body.slice(0, s) + tok + d.body.slice(e) });
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(s + tok.length, s + tok.length);
    });
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_1fr]">
      <nav aria-label="Templates" className="space-y-1">
        {TEMPLATE_NAMES.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => { setName(n); setMsg(null); }}
            aria-current={n === name}
            className={cn("flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition-colors", n === name ? "bg-accent-soft font-medium text-accent-soft-foreground" : "text-text hover:bg-surface-muted")}
          >
            <span>{TEMPLATE_LABELS[n]}{dirty(n) && <span className="ml-1 text-warning" title="Unsaved changes">*</span>}</span>
            <Badge tone={saved[n].enabled ? "success" : "neutral"}>{saved[n].enabled ? "On" : "Off"}</Badge>
          </button>
        ))}
      </nav>

      <div className="space-y-6">
        <Card>
          <CardHeader
            title={TEMPLATE_LABELS[name]}
            description="Disabled templates are never sent."
            actions={<Switch label="Enabled" checked={d.enabled} onChange={(e) => patch({ enabled: e.target.checked })} />}
          />
          <CardBody className="space-y-4">
            {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
            {errors.length > 0 && <Alert tone="warning">{errors.join(" ")}</Alert>}
            <Field label="Subject" htmlFor="t-subject"><Input id="t-subject" value={d.subject} onChange={(e) => patch({ subject: e.target.value })} maxLength={200} /></Field>
            <Field label="Body" htmlFor="t-body" hint="Plain text. Blank line = new paragraph. Links are made clickable automatically.">
              <div ref={wrapRef}><Textarea id="t-body" rows={11} value={d.body} onChange={(e) => patch({ body: e.target.value })} maxLength={8000} className="font-mono text-[13px]" /></div>
            </Field>
            <div>
              <div className="mb-1.5 text-xs font-medium text-muted">Insert variable</div>
              <div className="flex flex-wrap gap-1.5">
                {TEMPLATE_VARS[name].map((v) => (
                  <button key={v} type="button" onClick={() => insert(v)} className="rounded-md border border-border bg-surface-muted px-2 py-1 font-mono text-xs text-text hover:border-border-strong">
                    {`{{${v}}}`}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <Button loading={busy === "save"} disabled={errors.length > 0 || !dirty(name)} onClick={() => run("save", () => saveTemplate({ name, ...d }), () => setSaved((s) => ({ ...s, [name]: d })))}>Save template</Button>
              <Button variant="secondary" loading={busy === "test"} disabled={errors.length > 0} onClick={() => run("test", () => sendTestEmail({ name, ...d }))}>Send test to me</Button>
              <Button variant="ghost" loading={busy === "reset"} onClick={() => run("reset", () => resetTemplate(name), () => { setDrafts((s) => ({ ...s, [name]: DEFAULT_TEMPLATES[name] })); setSaved((s) => ({ ...s, [name]: DEFAULT_TEMPLATES[name] })); })}>Reset to default</Button>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Live preview" description="Rendered with sample data." />
          <CardBody className="space-y-3">
            <div className="rounded-lg border border-border bg-surface-muted px-3 py-2 text-sm"><span className="text-muted">Subject: </span><span className="font-medium text-text">{preview.subject}</span></div>
            <iframe title="Email preview" sandbox="" srcDoc={preview.html} className="h-96 w-full rounded-lg border border-border bg-white" />
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
