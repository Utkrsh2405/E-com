"use client";

import Link from "next/link";
import { useState } from "react";
import { AiSparkle, SparkleIcon, useAi } from "@/components/ai";
import { Button, Input } from "@/components/ui";
import { DIMENSIONS, METRICS } from "@/lib/reports/catalog";
import { saveReport } from "@/lib/reports/actions";
import { defToQuery, rankPresets, type SlimPreset } from "./def-query";

const EXAMPLES = ["Sales by state last 30 days", "Top 10 products by units this quarter", "Orders per weekday, excluding cancelled"];

/** "Describe the report you want": natural language to a validated definition. Nothing runs or saves until the user clicks. */
export function AiReportBox({ enabled, presets }: { enabled: boolean; presets: SlimPreset[] }) {
  const [q, setQ] = useState("");
  const ai = useAi("report.nlToDefinition");
  const res = ai.data;
  const def = res?.definition;
  const matches = def ? rankPresets(presets, def.metrics, def.dimensions) : [];
  const params = def ? [...new URLSearchParams(defToQuery(def)).entries()] : [];
  const query = def ? defToQuery(def) : "";

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (q.trim()) void ai.run({ question: q.trim() });
  }

  return (
    <section aria-label="Describe the report you want" className="mb-6 rounded-2xl border border-accent/30 bg-gradient-to-br from-accent-soft via-surface to-surface p-5">
      <h2 className="flex items-center gap-2 text-base font-semibold text-text">
        <SparkleIcon className="text-accent" /> Describe the report you want
      </h2>
      <p className="mt-0.5 text-sm text-muted">Ask in plain words. AI picks metrics and groupings from the report catalog; you review before running.</p>
      <form onSubmit={submit} className="mt-3 flex flex-wrap gap-2">
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          maxLength={500}
          placeholder="e.g. Which states bring the most sales this month?"
          aria-label="Describe the report you want"
          className="min-w-[14rem] flex-1"
        />
        <AiSparkle submit enabled={enabled} loading={ai.pending} disabled={!q.trim()} size="md" label="Build report" />
      </form>
      {enabled && !res && !ai.pending && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {EXAMPLES.map((x) => (
            <button key={x} type="button" onClick={() => setQ(x)} className="rounded-full border border-border bg-surface px-2.5 py-1 text-xs text-muted hover:border-accent hover:text-text focus-visible:outline-2 focus-visible:outline-ring">
              {x}
            </button>
          ))}
        </div>
      )}
      {ai.error && <p role="alert" className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{ai.error}</p>}

      {def && res && (
        <div className="mt-4 space-y-3 rounded-xl border border-border bg-surface p-4" aria-live="polite">
          <p className="text-sm text-text">{res.explanation}</p>
          <div className="flex flex-wrap gap-1.5 text-xs">
            {def.metrics.map((m) => (
              <span key={m} className="rounded-full bg-accent-soft px-2.5 py-1 font-medium text-accent-soft-foreground">{METRICS[m].label}</span>
            ))}
            {def.dimensions.map((d) => (
              <span key={d} className="rounded-full bg-surface-muted px-2.5 py-1 text-text">by {DIMENSIONS[d].label}</span>
            ))}
            <span className="rounded-full bg-surface-muted px-2.5 py-1 text-muted">{def.dateRange.from} to {def.dateRange.to}</span>
            {def.filters.excludeCancelled && <span className="rounded-full bg-surface-muted px-2.5 py-1 text-muted">excl. cancelled</span>}
          </div>
          <form action={saveReport} className="flex flex-wrap items-center gap-2">
            {params.map(([k, v], i) => (
              <input key={i} type="hidden" name={k} value={v} />
            ))}
            <Link href={`/admin/reports?${query}`} className="inline-flex items-center rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-accent-foreground hover:opacity-90 focus-visible:outline-2 focus-visible:outline-ring">
              Run it
            </Link>
            <Input name="name" maxLength={100} placeholder="Name to save" aria-label="Report name" className="w-48" />
            <Button type="submit" variant="secondary" size="sm">Save</Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => void ai.run({ question: q.trim() })} disabled={ai.pending || !q.trim()}>Regenerate</Button>
          </form>
          {matches.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted">Presets that match your question</p>
              <div className="flex flex-wrap gap-2">
                {matches.map((p) => (
                  <Link key={p.id} href={`/admin/reports?p=${p.id}`} title={p.description} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-medium text-text hover:border-accent focus-visible:outline-2 focus-visible:outline-ring">
                    <span aria-hidden>{p.icon}</span> {p.name}
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
