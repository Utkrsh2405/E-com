"use client";

import { useMemo, useState, useTransition } from "react";
import { Alert, Badge, Button, Card, CardBody, CardHeader, Switch } from "@/components/ui";
import { LLMS_MAX_BYTES, byteLength, validateLlmsText, type LlmsSettings } from "@/lib/site/llms";
import { autoGenerateLlms, resetLlms, saveLlms } from "./actions";

type Kind = "llms" | "full";

export function LlmsEditor({ initial, generated }: { initial: LlmsSettings; generated: { llms: string; full: string } }) {
  const [s, setS] = useState<LlmsSettings>({ ...initial, llms: initial.llms || generated.llms, full: initial.full || generated.full });
  const [kind, setKind] = useState<Kind>("llms");
  const [msg, setMsg] = useState<{ ok: boolean; lines: string[] } | null>(null);
  const [pending, start] = useTransition();

  const text = kind === "llms" ? s.llms : s.full;
  const auto = kind === "llms" ? s.llmsAuto : s.fullAuto;
  const errors = useMemo(() => validateLlmsText(text), [text]);
  const bytes = byteLength(text);
  const setText = (v: string) => setS((p) => (kind === "llms" ? { ...p, llms: v, llmsAuto: false } : { ...p, full: v, fullAuto: false }));

  const generate = () =>
    start(async () => {
      const r = await autoGenerateLlms(kind);
      if (!r.ok) return setMsg({ ok: false, lines: [r.error] });
      setS((p) => (kind === "llms" ? { ...p, llms: r.text, llmsAuto: true } : { ...p, full: r.text, fullAuto: true }));
      setMsg({ ok: true, lines: ["Generated from your store profile, collections, top products and policies. Review, then save."] });
    });

  const save = () =>
    start(async () => {
      const r = await saveLlms(s);
      setMsg(r.ok ? { ok: true, lines: [r.message] } : { ok: false, lines: r.errors });
    });

  const reset = () =>
    start(async () => {
      const r = await resetLlms();
      if (r.ok) setS({ llms: generated.llms, full: generated.full, llmsAuto: true, fullAuto: true });
      setMsg(r.ok ? { ok: true, lines: [r.message] } : { ok: false, lines: r.errors });
    });

  return (
    <div className="space-y-4">
      {msg ? (
        <Alert tone={msg.ok ? "success" : "danger"}>
          <ul role="status" className="list-disc pl-4">{msg.lines.map((l) => <li key={l}>{l}</li>)}</ul>
        </Alert>
      ) : null}

      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="File">
        {(["llms", "full"] as const).map((k) => (
          <Button key={k} role="tab" aria-selected={kind === k} size="sm" variant={kind === k ? "primary" : "secondary"} onClick={() => setKind(k)}>
            {k === "llms" ? "llms.txt" : "llms-full.txt"}
          </Button>
        ))}
        <Badge tone={auto ? "info" : "neutral"}>{auto ? "Auto-generated" : "Custom text"}</Badge>
        <a href={kind === "llms" ? "/llms.txt" : "/llms-full.txt"} target="_blank" rel="noopener" className="ml-auto text-sm underline">
          Open live file
        </a>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="Editor (Markdown)" description="Format: # Name, > summary, then ## sections with - [Title](url): note links." />
          <CardBody className="space-y-3">
            <textarea
              aria-label={`${kind === "llms" ? "llms.txt" : "llms-full.txt"} content`}
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={22}
              spellCheck={false}
              className="w-full rounded-md border border-border bg-surface px-3 py-2 font-mono text-xs focus-visible:outline-2 focus-visible:outline-ring"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
              <span>
                {text.length.toLocaleString()} characters, {(bytes / 1024).toFixed(1)} KB of {LLMS_MAX_BYTES / 1024} KB
              </span>
              <Switch label="Serve auto-generated version" checked={auto} onChange={(e) => setS((p) => (kind === "llms" ? { ...p, llmsAuto: e.target.checked } : { ...p, fullAuto: e.target.checked }))} />
            </div>
            {errors.map((e) => (
              <p key={e} className="text-xs text-danger">{e}</p>
            ))}
            <div className="flex flex-wrap gap-2">
              <Button onClick={save} loading={pending} disabled={errors.length > 0}>Save</Button>
              <Button variant="secondary" onClick={generate} loading={pending}>Auto-generate</Button>
              <Button variant="ghost" onClick={reset} disabled={pending}>Reset both to auto</Button>
            </div>
            <p className="text-xs text-muted">When &quot;Serve auto-generated&quot; is on, the live file is rebuilt from your catalog (refreshed when products or collections change) and your text here is ignored.</p>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Live preview" />
          <CardBody>
            <pre className="max-h-[34rem] overflow-auto whitespace-pre-wrap break-words rounded-md bg-surface-muted p-3 text-xs leading-relaxed" tabIndex={0}>{text || "(empty)"}</pre>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
