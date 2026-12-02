"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

export interface GalleryPreset {
  id: string;
  name: string;
  description: string;
  category: string;
  icon: string;
  chart: string;
  days: number;
  metrics: string[];
  dimensions: string[];
}
export interface GalleryCategory {
  id: string;
  icon: string;
  blurb: string;
}

const CHART_ICON: Record<string, string> = { line: "📈", area: "🌄", bar: "📊", hbar: "📶", donut: "🍩", auto: "✨" };

export function PresetGallery({ presets, categories, activeId }: { presets: GalleryPreset[]; categories: GalleryCategory[]; activeId?: string }) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string>("all");

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return presets.filter(
      (p) =>
        (cat === "all" || p.category === cat) &&
        (!needle || `${p.name} ${p.description} ${p.category} ${p.metrics.join(" ")} ${p.dimensions.join(" ")}`.toLowerCase().includes(needle)),
    );
  }, [presets, q, cat]);

  const pill = (active: boolean) =>
    `inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring ${
      active ? "border-accent bg-accent text-accent-foreground shadow-sm" : "border-border bg-surface text-text hover:border-border-strong hover:bg-surface-muted"
    }`;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[14rem] flex-1">
          <span aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">🔍</span>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={`Search ${presets.length} presets, e.g. "state", "profit", "hourly"`}
            aria-label="Search report presets"
            className="w-full rounded-lg border border-border bg-surface py-2.5 pl-9 pr-3 text-sm text-text placeholder:text-muted focus-visible:outline-2 focus-visible:outline-ring"
          />
        </div>
        <span className="text-xs text-muted" aria-live="polite">{shown.length} of {presets.length} presets</span>
      </div>

      <div className="mt-3 flex flex-wrap gap-2" role="tablist" aria-label="Preset categories">
        <button type="button" role="tab" aria-selected={cat === "all"} className={pill(cat === "all")} onClick={() => setCat("all")}>
          ✨ All <span className="opacity-70">{presets.length}</span>
        </button>
        {categories.map((c) => (
          <button key={c.id} type="button" role="tab" aria-selected={cat === c.id} className={pill(cat === c.id)} onClick={() => setCat(c.id)} title={c.blurb}>
            <span aria-hidden>{c.icon}</span> {c.id} <span className="opacity-70">{presets.filter((p) => p.category === c.id).length}</span>
          </button>
        ))}
      </div>

      <ul className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {shown.map((p) => (
          <li key={p.id}>
            <Link
              href={`/admin/reports?p=${p.id}`}
              className={`group flex h-full flex-col rounded-xl border p-4 transition-all hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-ring ${
                p.id === activeId ? "border-accent bg-accent-soft" : "border-border bg-surface hover:border-accent"
              }`}
            >
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-xl" aria-hidden>{p.icon}</span>
                <div className="min-w-0">
                  <p className="font-semibold leading-snug text-text group-hover:text-accent">{p.name}</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted">{p.description}</p>
                </div>
              </div>
              <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-3 text-[11px] text-muted">
                <span className="rounded-full bg-surface-muted px-2 py-0.5">{CHART_ICON[p.chart] ?? "📊"} {p.chart === "auto" ? "KPIs" : p.chart}</span>
                <span className="rounded-full bg-surface-muted px-2 py-0.5">{p.days === 1 ? "Today" : `Last ${p.days}d`}</span>
                <span className="rounded-full bg-surface-muted px-2 py-0.5">{p.metrics.length} metric{p.metrics.length === 1 ? "" : "s"}</span>
              </div>
            </Link>
          </li>
        ))}
      </ul>
      {!shown.length && <p className="mt-8 text-center text-sm text-muted">No presets match. Try a different word, or build your own below.</p>}
    </div>
  );
}
